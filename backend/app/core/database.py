from pathlib import Path
import psycopg
from dotenv import load_dotenv
from psycopg.types.json import Jsonb

load_dotenv(Path(__file__).resolve().parents[2] / '.env')


def connect():
    return psycopg.connect(connect_timeout=5)


def initialize():
    with connect() as conn:
        conn.execute('SELECT pg_advisory_xact_lock(73912301)')
        conn.execute('CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz DEFAULT now())')
        for filename in ['schema.sql', 'analytics.sql', 'datasets.sql', '001_design.sql', '002_activity.sql', '003_audit_security.sql']:
            if conn.execute('SELECT 1 FROM schema_migrations WHERE version=%s',(filename,)).fetchone():
                continue
            conn.execute(Path(__file__).with_name(filename).read_text(encoding='utf-8-sig'))
            conn.execute('INSERT INTO schema_migrations(version) VALUES(%s)',(filename,))

        conn.execute("""
            UPDATE experiments SET status='failed',finished_at=clock_timestamp(),failure_reason='Worker disconnected'
            WHERE status IN ('queued','running') AND pg_try_advisory_xact_lock(hashtextextended(id::text,0))
        """)


def workspace(conn, owner):
    conn.execute("SELECT set_config('modelmind.username', %s, true)", (owner or '',))


def register_version(conn, owner, metadata, root, frame):
    if root and not conn.execute('SELECT id FROM datasets WHERE id=%s AND owner_name=%s FOR UPDATE',
                                 (root,owner)).fetchone():
        raise ValueError('Dataset was not found in this workspace.')
    content = conn.execute(
        'INSERT INTO datasets(owner_name,original_name,content_sha256,byte_count,row_count,column_count) '
        'VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT(owner_name,content_sha256) DO UPDATE '
        'SET content_sha256=EXCLUDED.content_sha256 RETURNING id',(owner,*metadata)).fetchone()[0]
    root = root or content
    version = conn.execute(
        'INSERT INTO dataset_versions(owner_name,dataset_id,content_id,version_number,original_filename) '
        'SELECT %s,%s,%s,coalesce(max(version_number),0)+1,%s FROM dataset_versions WHERE dataset_id=%s '
        'ON CONFLICT(dataset_id,content_id) DO UPDATE SET content_id=EXCLUDED.content_id RETURNING id',
        (owner,root,content,metadata[0],root)).fetchone()[0]
    if not conn.execute('SELECT 1 FROM dataset_profiles WHERE version_id=%s',(version,)).fetchone():
        missing = frame.isna().sum()
        with conn.cursor() as cur:
            cur.executemany('INSERT INTO dataset_columns VALUES(%s,%s,%s,%s,%s,%s)', [
                (version,i,col,str(frame[col].dtype),int(missing[col]),int(frame[col].nunique()))
                for i,col in enumerate(frame,1)])
        conn.execute('INSERT INTO dataset_profiles(version_id,duplicate_rows,missing_cells) VALUES(%s,%s,%s)',
                     (version,int(frame.duplicated().sum()),int(missing.sum())))
    return root, version


def begin(conn, report, owner, metadata, root, frame):
    with conn.transaction():
        workspace(conn, owner)
        root, version = register_version(conn, owner, metadata, root, frame)
        report.update(dataset_id=str(root), dataset_version_id=str(version))
        conn.execute("INSERT INTO experiments(id,owner_name,dataset_id,dataset_version_id,report,status) "
                     "VALUES(%s,%s,%s,%s,%s,'queued')",(report['id'],owner,root,version,Jsonb(report)))
        if report['options']['strategy']=='agent':
            conn.execute("INSERT INTO agent_runs(experiment_id,strategy,configuration) VALUES(%s,'agent',%s)",
                         (report['id'],Jsonb(report['options'])))
    with conn.transaction():
        workspace(conn,owner)
        conn.execute("UPDATE experiments SET status='running',started_at=clock_timestamp() "
                     "WHERE id=%s AND status='queued'",(report['id'],))


def record_trial(conn, identifier, trial, agent, owner):
    with conn.transaction():
        workspace(conn, owner)
        conn.execute('INSERT INTO trials(experiment_id,trial_number,model,result) VALUES(%s,%s,%s,%s)',
                     (identifier,trial['trial'],trial['model'],Jsonb(trial)))
        if agent:
            conn.execute('INSERT INTO agent_observations VALUES(%s,%s,%s,%s)',
                         (identifier,trial['trial'],Jsonb(trial['validation']),trial['utility']))
            conn.execute('INSERT INTO agent_decisions SELECT %s,%s,code,version,%s,%s FROM knowledge_rules '
                         'WHERE version=1 AND description=%s',
                         (identifier,trial['trial'],trial['model'],Jsonb(trial['parameters']),trial['reason']))


def finish(conn, owner, report, path, checksum):
    identifier = report['id']
    with conn.transaction():
        workspace(conn,owner)
        conn.execute("UPDATE experiments SET report=%s,status='completed',finished_at=clock_timestamp() "
                     "WHERE id=%s",(Jsonb(report),identifier))
        with conn.cursor() as cur:
            cur.executemany('INSERT INTO experiment_test_metrics VALUES(%s,%s,%s)',
                            [(identifier,key,val) for key,val in report['test'].items() if type(val) in (int,float)])
        conn.execute('INSERT INTO model_artifacts(experiment_id,filename,trial_number,bytes,sha256) VALUES(%s,%s,%s,%s,%s)',
                     (identifier,path.name,report['trials'][0]['trial'],path.stat().st_size,checksum))
        conn.execute('UPDATE agent_runs SET stopping_reason=%s WHERE experiment_id=%s',
                     (report['stop_reason'],identifier))


def history(owner=None):
    with connect() as conn:
        workspace(conn, owner)
        return [row[0] for row in conn.execute("SELECT report FROM experiments WHERE status='completed' AND owner_name IS NOT DISTINCT FROM %s ORDER BY created_at DESC LIMIT 20", (owner,))]


def get(experiment_id, owner=None):
    with connect() as conn:
        workspace(conn, owner)
        row = conn.execute("SELECT report FROM experiments WHERE status='completed' AND id=%s AND owner_name IS NOT DISTINCT FROM %s", (experiment_id,owner)).fetchone()
        return row[0] if row else None


