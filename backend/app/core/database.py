from contextlib import contextmanager
import os
from pathlib import Path
import threading
import psycopg
from dotenv import load_dotenv
from psycopg.types.json import Jsonb

from .logging_config import get_logger

load_dotenv(Path(__file__).resolve().parents[2] / '.env')

logger = get_logger('database')

try:
    from psycopg_pool import ConnectionPool
except ImportError:
    ConnectionPool = None

_pool = None
_pool_lock = threading.Lock()


def _use_pool() -> bool:
    return ConnectionPool is not None and os.getenv('PG_USE_POOL', 'true').lower() == 'true'


def _conninfo() -> str:
    # Let libpq/psycopg read standard PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD env vars.
    parts = []
    for key, env_key in (
        ('host', 'PGHOST'),
        ('port', 'PGPORT'),
        ('dbname', 'PGDATABASE'),
        ('user', 'PGUSER'),
        ('password', 'PGPASSWORD'),
    ):
        val = os.getenv(env_key)
        if val is not None and val != '':
            escaped = val.replace('\\', '\\\\').replace("'", "\\'")
            parts.append(f"{key}='{escaped}'")
    parts.append('connect_timeout=5')
    return ' '.join(parts)


def get_pool():
    global _pool
    if not _use_pool():
        return None
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                min_size = int(os.getenv('PG_POOL_MIN_SIZE', '1'))
                max_size = int(os.getenv('PG_POOL_MAX_SIZE', '10'))
                timeout = float(os.getenv('PG_POOL_TIMEOUT', '10'))
                _pool = ConnectionPool(
                    conninfo=_conninfo(),
                    min_size=min_size,
                    max_size=max_size,
                    timeout=timeout,
                    open=True,
                )
                logger.info('PostgreSQL connection pool opened', extra={'extra_fields': {'min_size': min_size, 'max_size': max_size}})
    return _pool


def close_pool() -> None:
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.close()
            _pool = None
            logger.info('PostgreSQL connection pool closed')


def pool_stats() -> dict[str, object]:
    if _pool is None:
        return {'enabled': _use_pool(), 'initialized': False}
    stats = _pool.get_stats()
    return {'enabled': True, 'initialized': True, **stats}


@contextmanager
def connect(autocommit: bool = False):
    pool = get_pool() if not autocommit else None
    if pool is not None:
        with pool.connection() as conn:
            yield conn
    else:
        with psycopg.connect(connect_timeout=5, autocommit=autocommit) as conn:
            yield conn


MIGRATIONS = [
    'schema.sql',
    'analytics.sql',
    'datasets.sql',
    '001_design.sql',
    '002_activity.sql',
    '003_audit_security.sql',
    '004_jobs_and_citus_ready.sql',
    '005_dataset_metadata.sql',
    '006_citus_job_support.sql',
]


def split_sql_statements(source: str) -> list[str]:
    """Split migration SQL without treating quoted or commented semicolons as delimiters."""
    statements = []
    start = 0
    index = 0
    dollar_tag = None
    quote = None
    escape_string = False
    line_comment = False
    block_comment_depth = 0
    while index < len(source):
        if dollar_tag:
            end = source.find(dollar_tag, index)
            if end == -1:
                break
            index = end + len(dollar_tag)
            dollar_tag = None
            continue
        if line_comment:
            if source[index] == '\n':
                line_comment = False
            index += 1
            continue
        if block_comment_depth:
            if source[index:index + 2] == '/*':
                block_comment_depth += 1
                index += 2
            elif source[index:index + 2] == '*/':
                block_comment_depth -= 1
                index += 2
            else:
                index += 1
            continue
        if quote:
            if escape_string and source[index] == '\\':
                index += 2
            elif source[index] == quote:
                if index + 1 < len(source) and source[index + 1] == quote:
                    index += 2
                else:
                    quote = None
                    index += 1
            else:
                index += 1
            continue
        if source[index:index + 2] == '--':
            line_comment = True
            index += 2
            continue
        if source[index:index + 2] == '/*':
            block_comment_depth = 1
            index += 2
            continue
        if source[index] in ("'", '"'):
            quote = source[index]
            if quote == "'":
                previous = source[index - 1] if index else ''
                before_previous = source[index - 2] if index > 1 else ''
                escape_string = previous in ('e', 'E') and not (before_previous.isalnum() or before_previous in '_$')
            else:
                escape_string = False
            index += 1
            continue
        if source[index:index + 2] == '$$':
            dollar_tag = '$$'
            index += 2
            continue
        if source[index] == '$':
            end = source.find('$', index + 1)
            if end != -1:
                candidate = source[index:end + 1]
                tag = candidate[1:-1]
                if tag == '' or tag.replace('_', '').isalnum():
                    dollar_tag = candidate
                    index = end + 1
                    continue
        if source[index] == ';':
            statement = source[start:index + 1].strip()
            if statement:
                statements.append(statement)
            start = index + 1
        index += 1
    remainder = source[start:].strip()
    if remainder:
        statements.append(remainder)
    return statements


def initialize():
    with connect() as conn:
        conn.execute('SELECT pg_advisory_xact_lock(73912301)')
        conn.execute('CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz DEFAULT now())')
        if is_citus_enabled(conn):
            conn.execute("SET citus.multi_shard_modify_mode TO 'sequential'")
        for filename in MIGRATIONS:
            if conn.execute('SELECT 1 FROM schema_migrations WHERE version=%s', (filename,)).fetchone():
                continue
            if is_citus_enabled(conn) and filename not in (
                'schema.sql', '005_dataset_metadata.sql', '006_citus_job_support.sql'
            ):
                conn.execute('INSERT INTO schema_migrations(version) VALUES(%s)', (filename,))
                logger.info(
                    'Skipped local migration in Citus mode; cluster schema is owned by citus SQL',
                    extra={'extra_fields': {'migration': filename}},
                )
                continue
            migration_source = Path(__file__).with_name(filename).read_text(encoding='utf-8-sig')
            for statement in split_sql_statements(migration_source):
                conn.execute(statement)
            conn.execute('INSERT INTO schema_migrations(version) VALUES(%s)', (filename,))
            logger.info('Applied database migration', extra={'extra_fields': {'migration': filename}})

        if not is_citus_enabled(conn):
            conn.execute("""
                UPDATE experiments SET status='failed',finished_at=now(),failure_reason='Worker disconnected'
                WHERE status IN ('queued','running') AND pg_try_advisory_xact_lock(hashtextextended(id::text,0))
                  AND NOT EXISTS (
                    SELECT 1 FROM experiment_jobs j
                    WHERE j.experiment_id=experiments.id AND j.status IN ('pending','queued')
                  )
            """)


def workspace(conn, owner):
    conn.execute("SELECT set_config('modelmind.username', %s, true)", (owner or '',))


def register_version(conn, owner, metadata, root, frame):
    if root and not conn.execute('SELECT id FROM datasets WHERE id=%s AND owner_name=%s FOR UPDATE',
                                 (root, owner)).fetchone():
        raise ValueError('Dataset was not found in this workspace.')
    content = conn.execute(
        'INSERT INTO datasets(owner_name,original_name,content_sha256,byte_count,row_count,column_count) '
        'VALUES (%s,%s,%s,%s,%s,%s) ON CONFLICT(owner_name,content_sha256) DO UPDATE '
        'SET content_sha256=EXCLUDED.content_sha256 RETURNING id', (owner, *metadata)).fetchone()[0]
    root = root or content
    version = conn.execute(
        'INSERT INTO dataset_versions(owner_name,dataset_id,content_id,version_number,original_filename) '
        'SELECT %s,%s,%s,coalesce(max(version_number),0)+1,%s FROM dataset_versions '
        'WHERE owner_name=%s AND dataset_id=%s '
        'ON CONFLICT(owner_name,dataset_id,content_id) DO UPDATE '
        'SET content_id=EXCLUDED.content_id RETURNING id',
        (owner, root, content, metadata[0], owner, root)).fetchone()[0]
    if not conn.execute(
        'SELECT 1 FROM dataset_profiles WHERE owner_name=%s AND version_id=%s', (owner, version)
    ).fetchone():
        missing = frame.isna().sum()
        with conn.cursor() as cur:
            cur.executemany(
                'INSERT INTO dataset_columns(owner_name,version_id,position,name,data_type,missing_count,distinct_count) '
                'VALUES(%s,%s,%s,%s,%s,%s,%s)',
                [
                    (
                        owner, version, i, col, str(frame[col].dtype),
                        int(missing[col]), int(frame[col].nunique()),
                    )
                    for i, col in enumerate(frame, 1)
                ],
            )
        conn.execute(
            'INSERT INTO dataset_profiles(owner_name,version_id,duplicate_rows,missing_cells) VALUES(%s,%s,%s,%s)',
            (owner, version, int(frame.duplicated().sum()), int(missing.sum())))
    return root, version


def begin(conn, report, owner, metadata, root, frame):
    with conn.transaction():
        workspace(conn, owner)
        root, version = register_version(conn, owner, metadata, root, frame)
        report.update(dataset_id=str(root), dataset_version_id=str(version))
        conn.execute("INSERT INTO experiments(id,owner_name,dataset_id,dataset_version_id,report,status) "
                     "VALUES(%s,%s,%s,%s,%s,'queued')", (report['id'], owner, root, version, Jsonb(report)))
        if report['options']['strategy'] == 'agent':
            conn.execute(
                "INSERT INTO agent_runs(owner_name,experiment_id,strategy,configuration) "
                "VALUES(%s,%s,'agent',%s)",
                (owner, report['id'], Jsonb(report['options'])),
            )
    with conn.transaction():
        workspace(conn, owner)
        conn.execute(
            "UPDATE experiments SET status='running',started_at=now() "
            "WHERE owner_name=%s AND id=%s AND status='queued'",
            (owner, report['id']),
        )


def record_trial(conn, identifier, trial, agent, owner):
    with conn.transaction():
        workspace(conn, owner)
        conn.execute(
            'INSERT INTO trials(owner_name,experiment_id,trial_number,model,result) VALUES(%s,%s,%s,%s,%s) '
            'ON CONFLICT (owner_name,experiment_id,trial_number) DO NOTHING',
            (owner, identifier, trial['trial'], trial['model'], Jsonb(trial)),
        )
        if agent:
            conn.execute(
                'INSERT INTO agent_observations(owner_name,experiment_id,trial_number,validation,utility) '
                'VALUES(%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING',
                (owner, identifier, trial['trial'], Jsonb(trial['validation']), trial['utility']),
            )
            conn.execute(
                'INSERT INTO agent_decisions(owner_name,experiment_id,trial_number,rule_code,rule_version,'
                'selected_model,parameters) '
                'SELECT %s,%s,%s,code,version,%s,%s FROM knowledge_rules '
                'WHERE version=1 AND description=%s ON CONFLICT DO NOTHING',
                (owner, identifier, trial['trial'], trial['model'], Jsonb(trial['parameters']), trial['reason']),
            )


def finish(conn, owner, report, path, checksum):
    identifier = report['id']
    with conn.transaction():
        workspace(conn, owner)
        conn.execute(
            "UPDATE experiments SET report=%s,status='completed',finished_at=now() "
            "WHERE owner_name=%s AND id=%s",
            (Jsonb(report), owner, identifier),
        )
        with conn.cursor() as cur:
            cur.executemany(
                'INSERT INTO experiment_test_metrics(owner_name,experiment_id,metric_name,metric_value) '
                'VALUES(%s,%s,%s,%s) ON CONFLICT DO NOTHING',
                [
                    (owner, identifier, key, val)
                    for key, val in report['test'].items()
                    if type(val) in (int, float)
                ],
            )
        conn.execute(
            'INSERT INTO model_artifacts(owner_name,experiment_id,filename,trial_number,bytes,sha256) '
            'VALUES(%s,%s,%s,%s,%s,%s) '
            'ON CONFLICT (owner_name,experiment_id,filename) DO UPDATE '
            'SET bytes=EXCLUDED.bytes, sha256=EXCLUDED.sha256',
            (owner, identifier, path.name, report['trials'][0]['trial'], path.stat().st_size, checksum),
        )
        conn.execute(
            'UPDATE agent_runs SET stopping_reason=%s WHERE owner_name=%s AND experiment_id=%s',
            (report['stop_reason'], owner, identifier),
        )


def history(owner=None):
    with connect() as conn:
        workspace(conn, owner)
        return [row[0] for row in conn.execute("SELECT report FROM experiments WHERE status='completed' AND owner_name IS NOT DISTINCT FROM %s ORDER BY created_at DESC LIMIT 20", (owner,))]


def get(experiment_id, owner=None):
    with connect() as conn:
        workspace(conn, owner)
        row = conn.execute("SELECT report FROM experiments WHERE status='completed' AND id=%s AND owner_name IS NOT DISTINCT FROM %s", (experiment_id, owner)).fetchone()
        return row[0] if row else None


def is_citus_enabled(conn) -> bool:
    row = conn.execute("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname='citus')").fetchone()
    return bool(row and row[0])
