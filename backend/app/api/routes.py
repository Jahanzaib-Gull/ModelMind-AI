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
from app.schemas import SearchOptions, Task
from app.services import datasets, search
from app.services.reporting import write_exports

router = APIRouter(prefix='/api')
artifacts = Path(__file__).resolve().parents[2] / 'artifacts'


async def parse(file):
    raw = await file.read(datasets.MAX_CSV_BYTES + 1)
    return await run_in_threadpool(datasets.read_csv, raw)


@router.get('/health')
def health():
    with database.connect() as connection:
        connection.execute('SELECT 1')
    return {'status': 'ready'}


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
    with database.connect() as conn:
        conn.autocommit = True
        conn.execute("SELECT pg_advisory_lock(hashtextextended(%s,0))", (identifier,))
        database.begin(conn, header, owner, dataset_metadata, dataset_id, frame)
        try:
            model, report = search.run(frame, target, options, lambda trial: database.record_trial(
                conn, identifier, trial, options.strategy == 'agent', owner))
            report.update(header)
            joblib.dump(model, path)
            checksum = sha256()
            with path.open('rb') as stream:
                for block in iter(lambda: stream.read(1024*1024), b''):
                    checksum.update(block)
            database.finish(conn, owner, report, path, checksum.hexdigest())
        except Exception as exc:
            path.unlink(missing_ok=True)
            with conn.transaction():
                database.workspace(conn, owner)
                conn.execute("UPDATE experiments SET status='failed',finished_at=clock_timestamp(),failure_reason=%s "
                             "WHERE id=%s AND status='running'", (str(exc)[:500] if isinstance(exc, ValueError) else 'Training stopped due to a processing error.', identifier))
            raise
    return report


@router.get('/experiment-activity')
def activity(owner=Depends(require_studio_user)):
    with database.connect() as conn:
        database.workspace(conn, owner)
        rows = conn.execute("""
            SELECT to_jsonb(s) || jsonb_build_object('dataset_name',e.report->>'dataset_name',
                   'version',v.version_number,'budget',e.report#>'{options,trials}',
                   'winner',e.report#>>'{trials,0,model}','test_score',e.report->'test'->s.primary_metric)
            FROM experiment_summary s JOIN experiments e ON e.id=s.id
            LEFT JOIN dataset_versions v ON v.id=s.dataset_version_id
            WHERE s.owner_name=%s ORDER BY s.created_at DESC LIMIT 100
        """,(owner,))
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
        conn.execute('INSERT INTO predictions(experiment_id,row_count,artifact_id) '
                     'SELECT experiment_id,%s,id FROM model_artifacts WHERE experiment_id=%s AND filename=%s',
                     (len(values), identifier, path.name))
    return values


@router.get('/experiments/{identifier}')
def experiment(identifier: UUID, owner=Depends(require_studio_user)):
    report = database.get(identifier, owner)
    if not report:
        raise HTTPException(404, 'Experiment was not found in this workspace.')
    return report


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
                backend = Path(__file__).resolve().parents[2]
                write_exports(bundle, report)
                for name in ['predict.py', 'train_model.py', 'app/services/datasets.py', 'app/services/models.py']:
                    bundle.write(backend / name, name)
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)
    with database.connect() as conn:
        database.workspace(conn, owner)
        conn.execute("INSERT INTO model_artifacts(experiment_id,filename,artifact_type,bytes) "
                     "VALUES(%s,%s,'export_bundle',%s) ON CONFLICT(experiment_id,filename) DO NOTHING",
                     (identifier,path.name,path.stat().st_size))
    return FileResponse(path, filename=f'modelmind-{identifier}.zip')








@router.get('/datasets')
def catalog(owner=Depends(require_studio_user)):
    with database.connect() as conn:
        database.workspace(conn, owner)
        rows = conn.execute("""
            SELECT jsonb_build_object('root',r.id,'name',r.original_name,'version',v.version_number,
                'file',v.original_filename,'rows',c.row_count,'column_count',c.column_count,
                'missing',p.missing_cells,'duplicates',p.duplicate_rows,'columns',
                coalesce((SELECT jsonb_agg(jsonb_build_object('name',name,'type',data_type,
                    'missing',missing_count,'distinct',distinct_count) ORDER BY position)
                    FROM dataset_columns WHERE version_id=v.id),'[]'::jsonb))
            FROM dataset_versions v JOIN datasets r ON r.id=v.dataset_id
            JOIN datasets c ON c.id=v.content_id LEFT JOIN dataset_profiles p ON p.version_id=v.id
            WHERE v.owner_name=%s ORDER BY r.created_at DESC,v.version_number DESC
        """,(owner,))
        return [row[0] for row in rows]


@router.post('/datasets/{root}/versions')
def add_version(root: UUID, file: UploadFile = File(...), owner=Depends(require_studio_user)):
    raw = file.file.read(datasets.MAX_CSV_BYTES + 1)
    frame = datasets.read_csv(raw)
    filename = (file.filename or '').replace(chr(92), '/').rsplit('/',1)[-1][:255] or 'dataset.csv'
    metadata = (filename,sha256(raw).hexdigest(),len(raw),*frame.shape)
    with database.connect() as conn:
        database.workspace(conn,owner)
        _, version = database.register_version(conn,owner,metadata,root,frame)
        number = conn.execute('SELECT version_number FROM dataset_versions WHERE id=%s',(version,)).fetchone()[0]
        return {'version':number}


@router.get('/admin/database')
def database_overview(owner=Depends(require_user)):
    with database.connect() as conn:
        if not is_admin(conn, owner):
            raise HTTPException(403, 'An administrator account is required.')
        def records(query):
            return [r[0] for r in conn.execute(query)]
        usage = records("""SELECT to_jsonb(u) FROM (
            SELECT r.original_name AS name,count(DISTINCT v.id) AS versions,count(e.id) AS runs
            FROM datasets r JOIN dataset_versions v ON r.id=v.dataset_id
            LEFT JOIN experiments e ON e.dataset_version_id=v.id GROUP BY r.id ORDER BY runs DESC LIMIT 50
        ) u""")
        events = records("""SELECT to_jsonb(a) FROM (
            SELECT l.id,l.created_at,l.action,coalesce(e.experiment_name,e.report->>'dataset_name') AS name
            FROM audit_logs l LEFT JOIN experiments e ON e.id=l.experiment_id ORDER BY l.created_at DESC LIMIT 50
        ) a""")
        query = 'SELECT id,status,created_at FROM experiments ORDER BY created_at DESC LIMIT 20'
        plan = conn.execute('EXPLAIN (ANALYZE, BUFFERS) '+query).fetchall()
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
        return {'usage':usage,'events':events,'counts':counts,'query':query,'plan':[r[0] for r in plan],
                'tables':tables,'database':dict(zip(('name','version','size','users','trials','artifacts'), details))}
