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

from .accounts import require_user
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


@router.post('/datasets/inspect', dependencies=[Depends(require_user)])
async def inspect(file: UploadFile = File(...)):
    frame = await parse(file)
    return {'rows': len(frame), 'duplicates': int(frame.duplicated().sum()),
            'columns': [{'name': col, 'dtype': str(frame[col].dtype), 'missing': int(frame[col].isna().sum())}
                        for col in frame]}


@router.post('/datasets/recommend', dependencies=[Depends(require_user)])
async def recommend(file: UploadFile = File(...), target: str = Form(...), task: Task = Form('auto')):
    frame = await parse(file)
    _, _, profile = await run_in_threadpool(datasets.prepare, frame, target, task)
    return profile


def perform(frame, target, options, owner, dataset_name=None, experiment_name=None, dataset_metadata=None):
    model, report = search.run(frame, target, options)
    identifier = report['id'] = str(uuid4())
    report['dataset_name'] = dataset_name
    report['experiment_name'] = experiment_name
    report['created_at'] = datetime.now(timezone.utc).isoformat()
    artifacts.mkdir(exist_ok=True)
    path = artifacts / f'{identifier}.joblib'
    try:
        joblib.dump(model, path)
        database.save(report, owner, dataset_metadata)
    except Exception:
        path.unlink(missing_ok=True)
        raise
    return report


@router.post('/experiments', status_code=201)
async def train(file: UploadFile = File(...), target: str = Form(...), options: str = Form('{}'), owner=Depends(require_user), experiment_name: Annotated[str, Form(max_length=100)] = ''):
    try:
        settings = SearchOptions.model_validate_json(options)
    except ValidationError as exc:
        raise HTTPException(422, 'Invalid search settings.') from exc
    raw = await file.read(datasets.MAX_CSV_BYTES + 1)
    frame = await run_in_threadpool(datasets.read_csv, raw)
    filename = (file.filename or '').replace(chr(92), '/').rsplit('/', 1)[-1][:255] or 'dataset.csv'
    metadata = (filename, sha256(raw).hexdigest(), len(raw), *frame.shape)
    return await run_in_threadpool(perform, frame, target, settings, owner, filename,
                                   experiment_name.strip() or None, metadata)


@router.get('/experiments')
def history(owner=Depends(require_user)):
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
        conn.execute('INSERT INTO predictions(experiment_id, row_count) VALUES (%s,%s)', (identifier, len(values)))
    return values


@router.get('/experiments/{identifier}')
def experiment(identifier: UUID, owner=Depends(require_user)):
    report = database.get(identifier, owner)
    if not report:
        raise HTTPException(404, 'Experiment was not found in this workspace.')
    return report


@router.post('/experiments/{identifier}/predict')
async def predict(identifier: UUID, file: UploadFile = File(...), owner=Depends(require_user)):
    frame = await parse(file)
    return {'predictions': await run_in_threadpool(predict_rows, identifier, frame, owner)}


@router.get('/experiments/{identifier}/export')
def export(identifier: UUID, owner=Depends(require_user)):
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
    return FileResponse(path, filename=f'modelmind-{identifier}.zip')







