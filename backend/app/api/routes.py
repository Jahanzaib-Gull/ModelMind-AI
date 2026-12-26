import csv
from hashlib import sha256
from datetime import datetime, timezone
import io
import json
from pathlib import Path
from typing import Annotated
from uuid import UUID, uuid4
from zipfile import ZIP_DEFLATED, ZipFile

import joblib
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import ValidationError

from .accounts import require_user, require_studio_user, is_admin
from app.core import database
from app.core.logging_config import get_logger
from app.schemas import SearchOptions, Task
from app.services import datasets, jobs, search
from app.services.reporting import write_exports
from app.services.storage import export_filename, get_storage, model_filename

router = APIRouter(prefix='/api')
artifacts = Path(__file__).resolve().parents[2] / 'artifacts'
logger = get_logger('routes')


async def parse(file):
    raw = await file.read(datasets.MAX_CSV_BYTES + 1)
    return await run_in_threadpool(datasets.read_csv, raw)


@router.get('/health')
def health():
    with database.connect() as connection:
        connection.execute('SELECT 1')
        citus = database.is_citus_enabled(connection)
    return {'status': 'ready', 'citus': citus}


@router.get('/algorithms')
def list_algorithms():
    with database.connect() as conn:
        rows = conn.execute(
            """
            SELECT jsonb_build_object(
                'code', code, 'task', task, 'display_name', display_name,
                'max_training_rows', max_training_rows,
                'requires_numeric_only', requires_numeric_only,
                'hyperparameter_space', hyperparameter_space, 'notes', notes
            )
            FROM algorithm_configurations
            ORDER BY task, code
            """
        )
        return [row[0] for row in rows]


@router.post('/datasets/inspect', dependencies=[Depends(require_studio_user)])
async def inspect(file: UploadFile = File(...)):
    frame = await parse(file)
    return {'rows': len(frame), 'duplicates': int(frame.duplicated().sum()),
            'columns': [{'name': col, 'dtype': str(frame[col].dtype), 'missing': int(frame[col].isna().sum())}
                        for col in frame]}


@router.post('/datasets/recommend', dependencies=[Depends(require_studio_user)])
async def recommend(file: UploadFile = File(...), target: str = Form(...), task: Task = Form('auto')):
    frame = await parse(file)
    _, _, profile = await run_in_threadpool(datasets.prepare, frame, target, task)
    return profile


def perform(frame, target, options, owner, dataset_name, experiment_name, dataset_metadata, dataset_id=None):
    identifier = str(uuid4())
    header = dict(id=identifier, dataset_name=dataset_name, experiment_name=experiment_name, target=target,
                  options=options.model_dump(), created_at=datetime.now(timezone.utc).isoformat())
    artifacts.mkdir(exist_ok=True)
    path = artifacts / f'{identifier}.joblib'
    with database.connect(autocommit=True) as conn:
        conn.execute("SELECT pg_advisory_lock(hashtextextended(%s,0))", (identifier,))
        try:
            database.begin(conn, header, owner, dataset_metadata, dataset_id, frame)
            try:
                model, report = search.run(frame, target, options, lambda trial: database.record_trial(
                    conn, identifier, trial, options.strategy == 'agent', owner))
                report.update(header)
                joblib.dump(model, path)
                checksum = sha256()
                with path.open('rb') as stream:
                    for block in iter(lambda: stream.read(1024 * 1024), b''):
                        checksum.update(block)
                database.finish(conn, owner, report, path, checksum.hexdigest())
            except Exception as exc:
                path.unlink(missing_ok=True)
                if not isinstance(exc, ValueError):
                    logger.exception('Synchronous experiment training failed', extra={'extra_fields': {'experiment_id': identifier}})
                with conn.transaction():
                    database.workspace(conn, owner)
                    conn.execute(
                        "UPDATE experiments SET status='failed',finished_at=now(),failure_reason=%s "
                        "WHERE owner_name=%s AND id=%s AND status='running'",
                        (
                            str(exc)[:500] if isinstance(exc, ValueError)
                            else 'Training stopped due to a processing error.',
                            owner,
                            identifier,
                        ),
                    )
                raise
        finally:
            conn.execute("SELECT pg_advisory_unlock(hashtextextended(%s,0))", (identifier,))
    return report


@router.get('/experiment-activity')
def activity(owner=Depends(require_studio_user)):
    with database.connect() as conn:
        database.workspace(conn, owner)
        rows = conn.execute("""
            SELECT to_jsonb(s) || jsonb_build_object('dataset_name',e.report->>'dataset_name',
                   'version',v.version_number,'budget',e.report#>'{options,trials}',
                   'winner',e.report#>>'{trials,0,model}','test_score',e.report->'test'->s.primary_metric)
            FROM experiment_summary s JOIN experiments e
              ON e.owner_name=s.owner_name AND e.id=s.id
            LEFT JOIN dataset_versions v
              ON v.owner_name=s.owner_name AND v.id=s.dataset_version_id
            WHERE s.owner_name=%s ORDER BY s.created_at DESC LIMIT 100
        """, (owner,))
        return [row[0] for row in rows]


@router.post('/experiments', status_code=201)
async def train(file: UploadFile = File(...), target: str = Form(...), options: str = Form('{}'), owner=Depends(require_studio_user), experiment_name: Annotated[str, Form(max_length=100)] = '', dataset_id: UUID | None = Form(None)):
    try:
        settings = SearchOptions.model_validate_json(options)
    except ValidationError as exc:
        raise HTTPException(422, 'Invalid search settings.') from exc
    raw = await file.read(datasets.MAX_CSV_BYTES + 1)
    frame = await run_in_threadpool(datasets.read_csv, raw)
    filename = (file.filename or '').replace(chr(92), '/').rsplit('/', 1)[-1][:255] or 'dataset.csv'
    metadata = (filename, sha256(raw).hexdigest(), len(raw), *frame.shape)
    return await run_in_threadpool(perform, frame, target, settings, owner, filename,
                                   experiment_name.strip() or None, metadata, dataset_id)


@router.post('/experiments/jobs', status_code=202)
async def submit_experiment_job(
    file: UploadFile = File(...),
    target: str = Form(...),
    options: str = Form('{}'),
    owner=Depends(require_studio_user),
    experiment_name: Annotated[str, Form(max_length=100)] = '',
    dataset_id: UUID | None = Form(None),
):
    """Queue an experiment for background ML compute execution."""
    try:
        settings = SearchOptions.model_validate_json(options)
    except ValidationError as exc:
        raise HTTPException(422, 'Invalid search settings.') from exc
    raw = await file.read(datasets.MAX_CSV_BYTES + 1)
    frame = await run_in_threadpool(datasets.read_csv, raw)
    filename = (file.filename or '').replace(chr(92), '/').rsplit('/', 1)[-1][:255] or 'dataset.csv'
    return await run_in_threadpool(
        jobs.enqueue_experiment_job,
        raw, frame, target, settings, owner, filename, experiment_name.strip() or None, dataset_id,
    )


@router.get('/experiments/{identifier}/status')
def experiment_status(identifier: UUID, owner=Depends(require_studio_user)):
    status = jobs.get_job_status(identifier, owner)
    if not status:
        raise HTTPException(404, 'Experiment was not found in this workspace.')
    return status


@router.post('/experiments/{identifier}/cancel')
def cancel_experiment(identifier: UUID, owner=Depends(require_studio_user)):
    result = jobs.request_cancel(identifier, owner)
    if not result:
        raise HTTPException(404, 'Experiment was not found in this workspace.')
    return result


@router.get('/experiments')
def history(owner=Depends(require_studio_user)):
    return database.history(owner)


def lookup(identifier, owner):
    report = database.get(identifier, owner)
    path = artifacts / f'{identifier}.joblib'
    if not report or not path.is_file():
        raise HTTPException(404, 'Experiment artifact was not found.')
    return report, path


def predict_rows(identifier, frame, owner):
    report, path = lookup(identifier, owner)
    profile = report['profile']
    prepared = datasets.features(frame, profile['numeric'], profile['categorical'])
    values = joblib.load(path).predict(prepared).tolist()
    with database.connect() as conn:
        database.workspace(conn, owner)
        conn.execute(
            'INSERT INTO predictions(owner_name,experiment_id,row_count,artifact_id) '
            'SELECT owner_name,experiment_id,%s,id FROM model_artifacts '
            'WHERE owner_name=%s AND experiment_id=%s AND filename=%s',
            (len(values), owner, identifier, path.name),
        )
    return values


@router.get('/experiments/{identifier}')
def experiment(identifier: UUID, owner=Depends(require_studio_user)):
    report = database.get(identifier, owner)
    if not report:
        raise HTTPException(404, 'Experiment was not found in this workspace.')
    return report


@router.delete('/experiments/{identifier}')
def delete_experiment(identifier: UUID, owner=Depends(require_studio_user)):
    storage = get_storage()
    with database.connect() as conn:
        with conn.transaction():
            database.workspace(conn, owner)
            row = conn.execute(
                'SELECT id FROM experiments WHERE id=%s AND owner_name IS NOT DISTINCT FROM %s',
                (identifier, owner),
            ).fetchone()
            if not row:
                raise HTTPException(404, 'Experiment was not found in this workspace.')
            conn.execute(
                'DELETE FROM predictions WHERE owner_name=%s AND experiment_id=%s',
                (owner, identifier),
            )
            conn.execute('DELETE FROM experiments WHERE id=%s AND owner_name IS NOT DISTINCT FROM %s', (identifier, owner))
            conn.execute(
                "INSERT INTO audit_logs(owner_name,experiment_id,action) "
                "VALUES(%s,%s,'experiment.deleted')",
                (owner, identifier),
            )

    removed_files = []
    for name in (model_filename(identifier), export_filename(identifier)):
        if storage.delete('models', name):
            removed_files.append(name)
    logger.info('Deleted experiment', extra={'extra_fields': {'experiment_id': str(identifier), 'owner': owner, 'removed_files': len(removed_files)}})
    return {'deleted': str(identifier), 'removed_artifacts': removed_files}


@router.post('/experiments/{identifier}/predict')
async def predict(identifier: UUID, file: UploadFile = File(...), owner=Depends(require_studio_user)):
    frame = await parse(file)
    return {'predictions': await run_in_threadpool(predict_rows, identifier, frame, owner)}


@router.get('/experiments/{identifier}/export')
def export(identifier: UUID, owner=Depends(require_studio_user)):
    report, model = lookup(identifier, owner)
    path = artifacts / f'{identifier}-report-v2.zip'
    if not path.exists():
        temp = artifacts / f'{uuid4()}.tmp'
        try:
            rankings = io.StringIO()
            writer = csv.writer(rankings)
            writer.writerow(['trial', 'model', report['metric'], 'utility', 'fit_seconds'])
            writer.writerows((row['trial'], row['model'], row['validation'][report['metric']],
                              row['utility'], row['seconds']) for row in report['trials'])
            with ZipFile(temp, 'w', ZIP_DEFLATED) as bundle:
                bundle.write(model, 'trained_model.joblib')
                bundle.writestr('report.json', json.dumps(report, indent=2))
                bundle.writestr('model_comparison.csv', rankings.getvalue())
                bundle.writestr('app/__init__.py', '')
                bundle.writestr('app/services/__init__.py', '')
                backend = Path(__file__).resolve().parents[2]
                write_exports(bundle, report)
                for name in ['predict.py', 'train_model.py', 'app/services/datasets.py', 'app/services/models.py']:
                    bundle.write(backend / name, name)
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)
    with database.connect() as conn:
        database.workspace(conn, owner)
        conn.execute(
            "INSERT INTO model_artifacts(owner_name,experiment_id,filename,artifact_type,bytes) "
            "VALUES(%s,%s,%s,'export_bundle',%s) "
            "ON CONFLICT(owner_name,experiment_id,filename) DO NOTHING",
            (owner, identifier, path.name, path.stat().st_size),
        )
    return FileResponse(path, filename=f'modelmind-{identifier}.zip')


@router.get('/datasets')
def catalog(owner=Depends(require_studio_user)):
    with database.connect() as conn:
        database.workspace(conn, owner)
        versions = conn.execute(
            'SELECT id,dataset_id,content_id,version_number,original_filename '
            'FROM dataset_versions WHERE owner_name=%s ORDER BY created_at DESC,version_number DESC',
            (owner,),
        ).fetchall()
        if not versions:
            return []

        version_ids = [row[0] for row in versions]
        dataset_ids = list({row[1] for row in versions} | {row[2] for row in versions})
        datasets_by_id = {
            row[0]: row[1:]
            for row in conn.execute(
                'SELECT id,original_name,row_count,column_count FROM datasets '
                'WHERE owner_name=%s AND id=ANY(%s)',
                (owner, dataset_ids),
            )
        }
        profiles_by_version = {
            row[0]: row[1:]
            for row in conn.execute(
                'SELECT version_id,missing_cells,duplicate_rows FROM dataset_profiles '
                'WHERE owner_name=%s AND version_id=ANY(%s)',
                (owner, version_ids),
            )
        }
        columns_by_version = {}
        for version_id, name, data_type, missing, distinct in conn.execute(
            'SELECT version_id,name,data_type,missing_count,distinct_count FROM dataset_columns '
            'WHERE owner_name=%s AND version_id=ANY(%s) ORDER BY version_id,position',
            (owner, version_ids),
        ):
            columns_by_version.setdefault(version_id, []).append({
                'name': name,
                'type': data_type,
                'missing': missing,
                'distinct': distinct,
            })

        result = []
        for version_id, root_id, content_id, version_number, filename in versions:
            root_name, _, _ = datasets_by_id[root_id]
            _, row_count, column_count = datasets_by_id[content_id]
            missing, duplicates = profiles_by_version.get(version_id, (None, None))
            result.append({
                'root': str(root_id),
                'name': root_name,
                'version': version_number,
                'file': filename,
                'rows': row_count,
                'column_count': column_count,
                'missing': missing,
                'duplicates': duplicates,
                'columns': columns_by_version.get(version_id, []),
            })
        return result


@router.delete('/datasets/{root}')
def delete_dataset(root: UUID, owner=Depends(require_studio_user)):
    with database.connect() as conn:
        with conn.transaction():
            database.workspace(conn, owner)
            row = conn.execute(
                'SELECT id FROM datasets WHERE id=%s AND owner_name=%s',
                (root, owner),
            ).fetchone()
            if not row:
                raise HTTPException(404, 'Dataset was not found in this workspace.')
            linked = conn.execute(
                'SELECT count(*) FROM experiments WHERE dataset_id=%s AND owner_name=%s',
                (root, owner),
            ).fetchone()[0]
            if linked > 0:
                raise HTTPException(
                    409,
                    f'Cannot delete dataset while {linked} experiment(s) reference it. Delete those experiments first.',
                )
            version_ids = [
                r[0] for r in conn.execute(
                    'SELECT id FROM dataset_versions WHERE dataset_id=%s AND owner_name=%s',
                    (root, owner),
                )
            ]
            if version_ids:
                conn.execute(
                    'DELETE FROM dataset_columns WHERE owner_name=%s AND version_id=ANY(%s)',
                    (owner, version_ids),
                )
                conn.execute(
                    'DELETE FROM dataset_profiles WHERE owner_name=%s AND version_id=ANY(%s)',
                    (owner, version_ids),
                )
                conn.execute(
                    'DELETE FROM dataset_versions WHERE owner_name=%s AND id=ANY(%s)',
                    (owner, version_ids),
                )
            conn.execute('DELETE FROM datasets WHERE id=%s AND owner_name=%s', (root, owner))
    logger.info('Deleted dataset', extra={'extra_fields': {'dataset_id': str(root), 'owner': owner}})
    return {'deleted': str(root)}


@router.post('/datasets/{root}/versions')
async def add_version(root: UUID, file: UploadFile = File(...), owner=Depends(require_studio_user)):
    raw = await file.read(datasets.MAX_CSV_BYTES + 1)
    frame = await run_in_threadpool(datasets.read_csv, raw)
    filename = (file.filename or '').replace(chr(92), '/').rsplit('/', 1)[-1][:255] or 'dataset.csv'
    metadata = (filename, sha256(raw).hexdigest(), len(raw), *frame.shape)

    def _save():
        with database.connect() as conn:
            database.workspace(conn, owner)
            _, version = database.register_version(conn, owner, metadata, root, frame)
            number = conn.execute(
                'SELECT version_number FROM dataset_versions WHERE owner_name=%s AND id=%s',
                (owner, version),
            ).fetchone()[0]
            return {'version': number}

    return await run_in_threadpool(_save)


@router.get('/admin/database')
def database_overview(owner=Depends(require_user)):
    with database.connect() as conn:
        if not is_admin(conn, owner):
            raise HTTPException(403, 'An administrator account is required.')

        def records(query):
            return [r[0] for r in conn.execute(query)]

        usage = records("""SELECT to_jsonb(u) FROM (
            SELECT r.original_name AS name,count(DISTINCT v.id) AS versions,count(e.id) AS runs
            FROM datasets r JOIN dataset_versions v ON r.owner_name=v.owner_name AND r.id=v.dataset_id
            LEFT JOIN experiments e ON e.dataset_version_id=v.id GROUP BY r.id ORDER BY runs DESC LIMIT 50
        ) u""")
        events = records("""SELECT to_jsonb(a) FROM (
            SELECT l.id,l.created_at,l.action,coalesce(e.experiment_name,e.report->>'dataset_name') AS name
            FROM audit_logs l LEFT JOIN experiments e ON e.id=l.experiment_id ORDER BY l.created_at DESC LIMIT 50
        ) a""")
        query = 'SELECT id,status,created_at FROM experiments ORDER BY created_at DESC LIMIT 20'
        plan = conn.execute('EXPLAIN (ANALYZE, BUFFERS) ' + query).fetchall()
        counts = dict(conn.execute('SELECT status,count(*) FROM experiments GROUP BY status').fetchall())
        tables = records("""
            SELECT jsonb_build_object(
                'name',t.relname,'size',pg_size_pretty(pg_total_relation_size(t.oid)),
                'columns',(SELECT jsonb_agg(jsonb_build_object('name',a.attname,
                    'type',format_type(a.atttypid,a.atttypmod)) ORDER BY a.attnum)
                    FROM pg_attribute a WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped),
                'keys',ARRAY(SELECT pg_get_constraintdef(k.oid) FROM pg_constraint k
                    WHERE k.conrelid=t.oid AND k.contype IN ('p','f','u') ORDER BY k.contype,k.conname),
                'indexes',ARRAY(SELECT pg_get_indexdef(i.indexrelid) FROM pg_index i
                    WHERE i.indrelid=t.oid ORDER BY i.indexrelid::regclass::text),
                'rls',t.relrowsecurity)
            FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace
            WHERE n.nspname=current_schema() AND t.relkind IN ('r','p') AND NOT t.relispartition
            ORDER BY t.relname
        """)
        details = conn.execute("""
            SELECT current_database(),current_setting('server_version'),
                   pg_size_pretty(pg_database_size(current_database())),
                   (SELECT count(*) FROM users),(SELECT count(*) FROM trials),
                   (SELECT count(*) FROM model_artifacts)
        """).fetchone()
        return {'usage': usage, 'events': events, 'counts': counts, 'query': query, 'plan': [r[0] for r in plan],
                'tables': tables, 'database': dict(zip(('name', 'version', 'size', 'users', 'trials', 'artifacts'), details))}
