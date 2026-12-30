import hashlib
import io
import json
import time
from uuid import uuid4
from zipfile import ZipFile

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.core import database
from app.core.database import connect
from app.core.rate_limit import login_limiter, register_limiter
from app.api.admin import cluster_status
from app.main import app


def test_admin_cluster_status_includes_shard_placements_when_citus_is_enabled():
    with connect() as conn:
        if not database.is_citus_enabled(conn):
            pytest.skip('Citus is not enabled for this test database.')
        payload = cluster_status(conn)

    assert payload['mode'] == 'citus_distributed'
    assert payload['citus_installed'] is True
    assert isinstance(payload['shard_placements'], list)
    if payload['shard_placements']:
        assert {'table_name', 'nodename', 'nodeport', 'shards'} <= payload['shard_placements'][0].keys()


def _sample_csv() -> bytes:
    lines = ['age,income,approved']
    for i in range(60):
        age = 20 + (i % 35)
        income = 30000 + (i % 10) * 7000
        approved = 'yes' if (income > 55000 or age > 40) else 'no'
        lines.append(f'{age},{income},{approved}')
    return ('\n'.join(lines) + '\n').encode('utf-8')


def test_health_and_algorithms():
    with TestClient(app) as client:
        r = client.get('/api/health')
        assert r.status_code == 200
        assert r.json()['status'] == 'ready'
        assert isinstance(r.json()['citus'], bool)
        assert 'X-Request-ID' in r.headers

        algos = client.get('/api/algorithms')
        assert algos.status_code == 200
        codes = {item['code'] for item in algos.json()}
        assert 'Ridge' in codes
        assert 'RandomForestClassifier' in codes
        assert len(codes) >= 15


def test_dataset_version_registration_is_idempotent_for_same_content():
    username = f'pytest_{uuid4().hex[:10]}'
    csv_bytes = b'age,income,approved\n25,42000,no\n42,79000,yes\n'
    frame = pd.read_csv(io.BytesIO(csv_bytes))
    metadata = ('repeat.csv', hashlib.sha256(csv_bytes).hexdigest(), len(csv_bytes), *frame.shape)

    with TestClient(app) as client:
        try:
            assert client.post(
                '/api/account/register',
                json={'username': username, 'password': 'SafeTestPassword!123'},
            ).status_code == 200

            with pytest.raises(RuntimeError, match='rollback test writes'):
                with connect() as conn:
                    with conn.transaction():
                        database.workspace(conn, username)
                        root, version = database.register_version(conn, username, metadata, None, frame)
                        repeated_root, repeated_version = database.register_version(
                            conn, username, metadata, root, frame
                        )
                        assert repeated_root == root
                        assert repeated_version == version
                        raise RuntimeError('rollback test writes')
        finally:
            with connect() as conn:
                conn.execute('DELETE FROM users WHERE username=%s', (username,))


def test_auth_job_lifecycle_predict_export_delete():
    login_limiter.reset()
    register_limiter.reset()
    username = f'pytest_{uuid4().hex[:10]}'
    password = 'SafeTestPassword!123'
    new_password = 'NewSafePassword!456'

    with TestClient(app) as client:
        try:
            # Unauthorized access blocked
            assert client.get('/api/experiments').status_code == 401
            assert client.get('/api/admin/cluster').status_code == 401

            # Register & duplicate check
            r = client.post('/api/account/register', json={'username': username, 'password': password})
            assert r.status_code == 200
            dup = client.post('/api/account/register', json={'username': username, 'password': password})
            assert dup.status_code == 409

            # Non-admin blocked from admin endpoints
            assert client.get('/api/admin/cluster').status_code == 403

            # Profile update & password change
            assert client.patch('/api/account/profile', json={'display_name': 'Pytest User'}).status_code == 200
            assert client.get('/api/account/me').json()['username'] == 'Pytest User'
            assert client.post('/api/account/password', json={'current_password': password, 'new_password': new_password}).status_code == 200

            # Enqueue background job
            csv_bytes = _sample_csv()
            opts = json.dumps({'task': 'classification', 'strategy': 'agent', 'trials': 3, 'seconds': 30})
            job_res = client.post(
                '/api/experiments/jobs',
                files={'file': ('pytest_sample.csv', csv_bytes, 'text/csv')},
                data={'target': 'approved', 'options': opts, 'experiment_name': 'Pytest Job'},
            )
            assert job_res.status_code == 202, job_res.text
            exp_id = job_res.json()['id']
            dataset_id = job_res.json()['dataset_id']

            # Poll until completed
            deadline = time.time() + 30
            status_payload = None
            while time.time() < deadline:
                s = client.get(f'/api/experiments/{exp_id}/status')
                assert s.status_code == 200
                status_payload = s.json()
                if status_payload['status'] in ('completed', 'failed', 'cancelled'):
                    break
                time.sleep(0.3)
            assert status_payload is not None and status_payload['status'] == 'completed', status_payload
            assert status_payload['progress_percent'] == 100

            # Predict
            pred = client.post(
                f'/api/experiments/{exp_id}/predict',
                files={'file': ('pred.csv', b'age,income\n30,70000\n22,35000\n', 'text/csv')},
            )
            assert pred.status_code == 200
            assert len(pred.json()['predictions']) == 2

            # Export ZIP integrity
            exp_zip = client.get(f'/api/experiments/{exp_id}/export')
            assert exp_zip.status_code == 200
            with ZipFile(io.BytesIO(exp_zip.content)) as zf:
                names = set(zf.namelist())
                assert 'trained_model.joblib' in names
                assert 'report.json' in names
                assert 'experiment_report.pdf' in names
                assert 'app/__init__.py' in names
                assert 'app/services/__init__.py' in names

            # Delete experiment then dataset
            del_exp = client.delete(f'/api/experiments/{exp_id}')
            assert del_exp.status_code == 200
            assert client.get(f'/api/experiments/{exp_id}').status_code == 404

            del_ds = client.delete(f'/api/datasets/{dataset_id}')
            assert del_ds.status_code == 200

            # Revoke sessions
            assert client.post('/api/account/sessions/revoke').status_code == 200
            assert client.get('/api/experiments').status_code == 401
        finally:
            # Clean up throwaway test user & audit rows
            with connect() as conn:
                conn.execute('DELETE FROM sessions WHERE username=%s', (username,))
                conn.execute('DELETE FROM audit_logs WHERE experiment_id IN (SELECT id FROM experiments WHERE owner_name=%s)', (username,))
                conn.execute('DELETE FROM experiments WHERE owner_name=%s', (username,))
                conn.execute('DELETE FROM dataset_versions WHERE owner_name=%s', (username,))
                conn.execute('DELETE FROM datasets WHERE owner_name=%s', (username,))
                conn.execute('DELETE FROM users WHERE username=%s', (username,))
