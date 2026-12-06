from pathlib import Path
import psycopg
from dotenv import load_dotenv
from psycopg.types.json import Jsonb

load_dotenv(Path(__file__).resolve().parents[2] / '.env')


def connect():
    return psycopg.connect(connect_timeout=5)


def initialize():
    with connect() as conn:
        for filename in ['schema.sql', 'analytics.sql', 'datasets.sql']:
            conn.execute(Path(__file__).with_name(filename).read_text(encoding='utf-8'))


def workspace(conn, owner):
    conn.execute("SELECT set_config('modelmind.username', %s, true)", (owner or '',))


def save(report, owner=None, dataset=None):
    with connect() as conn:
        workspace(conn, owner)
        dataset_id = None
        if dataset is not None:
            dataset_id = conn.execute(
                'INSERT INTO datasets(owner_name,original_name,content_sha256,byte_count,row_count,column_count) '
                'VALUES (%s,%s,%s,%s,%s,%s) '
                'ON CONFLICT (owner_name,content_sha256) DO UPDATE SET content_sha256=EXCLUDED.content_sha256 '
                'RETURNING id',
                (owner, *dataset),
            ).fetchone()[0]
            report['dataset_id'] = str(dataset_id)
        conn.execute(
            'INSERT INTO experiments(id,created_at,report,owner_name,dataset_id) '
            'VALUES (%s,coalesce(%s::timestamptz,now()),%s,%s,%s)',
            (report['id'], report.get('created_at'), Jsonb(report), owner, dataset_id),
        )
        with conn.cursor() as cursor:
            cursor.executemany('INSERT INTO trials VALUES (%s, %s, %s, %s)', [
                (report['id'], trial['trial'], trial['model'], Jsonb(trial)) for trial in report['trials']
            ])
            cursor.executemany(
                'INSERT INTO experiment_test_metrics VALUES (%s,%s,%s)',
                [(report['id'], name, value) for name, value in report['test'].items()
                 if type(value) in (int, float)],
            )


def history(owner=None):
    with connect() as conn:
        workspace(conn, owner)
        return [row[0] for row in conn.execute('SELECT report FROM experiments WHERE owner_name IS NOT DISTINCT FROM %s ORDER BY created_at DESC LIMIT 20', (owner,))]


def get(experiment_id, owner=None):
    with connect() as conn:
        workspace(conn, owner)
        row = conn.execute('SELECT report FROM experiments WHERE id=%s AND owner_name IS NOT DISTINCT FROM %s', (experiment_id,owner)).fetchone()
        return row[0] if row else None


