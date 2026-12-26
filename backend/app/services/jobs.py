"""Persistent PostgreSQL-backed background ML compute job queue."""
from datetime import datetime, timezone
from hashlib import sha256
import os
import socket
import threading
from uuid import uuid4

import joblib
from psycopg.types.json import Jsonb

from app.core import database
from app.core.logging_config import get_logger
from app.schemas import SearchOptions
from app.services import datasets, search
from app.services.storage import dataset_filename, get_storage, model_filename

logger = get_logger('jobs')


def default_worker_id() -> str:
    return f'{socket.gethostname()}-{os.getpid()}'


def worker_mode() -> str:
    return os.getenv('BACKGROUND_WORKER_MODE', 'embedded').lower()


def enqueue_experiment_job(
    raw_csv: bytes,
    frame,
    target: str,
    options: SearchOptions,
    owner: str,
    dataset_name: str,
    experiment_name: str | None,
    dataset_id=None,
) -> dict:
    """Persist CSV, create experiment + job rows atomically, and return initial status payload."""
    identifier = str(uuid4())
    csv_hash = sha256(raw_csv).hexdigest()
    storage = get_storage()
    storage_key = dataset_filename(csv_hash)
    if not storage.exists('datasets', storage_key):
        storage.save_bytes('datasets', storage_key, raw_csv)

    header = {
        'id': identifier,
        'dataset_name': dataset_name,
        'experiment_name': experiment_name,
        'target': target,
        'options': options.model_dump(),
        'created_at': datetime.now(timezone.utc).isoformat(),
    }
    metadata = (dataset_name, csv_hash, len(raw_csv), *frame.shape)

    with database.connect() as conn:
        with conn.transaction():
            database.workspace(conn, owner)
            root, version = database.register_version(conn, owner, metadata, dataset_id, frame)
            header.update(dataset_id=str(root), dataset_version_id=str(version))
            conn.execute(
                "INSERT INTO experiments(id,owner_name,dataset_id,dataset_version_id,report,status) "
                "VALUES(%s,%s,%s,%s,%s,'queued')",
                (identifier, owner, root, version, Jsonb(header)),
            )
            if options.strategy == 'agent':
                conn.execute(
                    "INSERT INTO agent_runs(owner_name,experiment_id,strategy,configuration) "
                    "VALUES(%s,%s,'agent',%s)",
                    (owner, identifier, Jsonb(options.model_dump())),
                )
            conn.execute(
                "INSERT INTO experiment_jobs("
                "  experiment_id,owner_name,dataset_storage_key,dataset_name,dataset_id,"
                "  target_column,options,status,total_trials"
                ") VALUES (%s,%s,%s,%s,%s,%s,%s,'queued',%s)",
                (identifier, owner, storage_key, dataset_name, root, target, Jsonb(options.model_dump()), options.trials),
            )

    logger.info(
        'Enqueued background training job',
        extra={'extra_fields': {'experiment_id': identifier, 'owner': owner, 'strategy': options.strategy}},
    )
    if worker_mode() == 'embedded':
        spawn_embedded_job(identifier)

    return {
        'id': identifier,
        'status': 'queued',
        'dataset_id': str(root),
        'dataset_version_id': str(version),
        'dataset_name': dataset_name,
        'experiment_name': experiment_name,
        'target': target,
        'current_trial': 0,
        'total_trials': options.trials,
        'progress_percent': 0,
        'created_at': header['created_at'],
    }


def _claim_job(conn, worker_id: str, experiment_id: str | None = None) -> dict | None:
    with conn.transaction():
        if experiment_id:
            row = conn.execute(
                """
                SELECT j.experiment_id, j.owner_name, j.dataset_storage_key, j.dataset_name,
                       j.target_column, j.options, j.attempts, j.max_attempts
                FROM experiment_jobs j
                WHERE j.experiment_id=%s AND j.status IN ('pending','queued')
                """,
                (experiment_id,),
            ).fetchone()
        else:
            row = conn.execute(
                """
                SELECT j.experiment_id, j.owner_name, j.dataset_storage_key, j.dataset_name,
                       j.target_column, j.options, j.attempts, j.max_attempts
                FROM experiment_jobs j
                WHERE j.status IN ('pending','queued')
                ORDER BY j.created_at ASC
                LIMIT 1
                """
            ).fetchone()
        if not row:
            return None
        exp_id, owner, storage_key, dataset_name, target, options_json, attempts, max_attempts = row
        database.workspace(conn, owner)
        started_at = datetime.now(timezone.utc)
        claimed = conn.execute(
            """
            UPDATE experiment_jobs
            SET status='running', worker_id=%s, attempts=attempts+1,
                started_at=coalesce(started_at, %s), heartbeat_at=%s
            WHERE experiment_id=%s AND owner_name=%s AND status IN ('pending','queued')
            """,
            (worker_id, started_at, started_at, exp_id, owner),
        ).rowcount
        if claimed != 1:
            return None
        conn.execute(
            "UPDATE experiments SET status='running', started_at=coalesce(started_at, %s) "
            "WHERE id=%s AND owner_name=%s AND status IN ('pending','queued')",
            (started_at, exp_id, owner),
        )
        return {
            'experiment_id': str(exp_id),
            'owner': owner,
            'dataset_storage_key': storage_key,
            'dataset_name': dataset_name,
            'target': target,
            'options': SearchOptions.model_validate(options_json),
            'attempts': attempts + 1,
            'max_attempts': max_attempts,
        }


def execute_job(job: dict, worker_id: str | None = None) -> str:
    """Execute a claimed job end-to-end. Returns final status."""
    exp_id = job['experiment_id']
    owner = job['owner']
    options: SearchOptions = job['options']
    wid = worker_id or default_worker_id()
    storage = get_storage()
    model_name = model_filename(exp_id)
    model_path = storage.resolve_path('models', model_name)
    best_utility = float('-inf')

    logger.info('Starting ML job execution', extra={'extra_fields': {'experiment_id': exp_id, 'worker_id': wid}})

    with database.connect(autocommit=True) as conn:
        conn.execute('SELECT pg_advisory_lock(hashtextextended(%s,0))', (exp_id,))
        try:
            dataset_path = storage.resolve_path('datasets', job['dataset_storage_key'])
            if not dataset_path.is_file():
                raise ValueError('Stored dataset file is missing for this job.')
            frame = datasets.read_csv(dataset_path.read_bytes())

            def on_trial(trial: dict) -> None:
                nonlocal best_utility
                database.record_trial(conn, exp_id, trial, options.strategy == 'agent', owner)
                best_utility = max(best_utility, float(trial['utility']))
                with conn.transaction():
                    database.workspace(conn, owner)
                    conn.execute(
                        """
                        UPDATE experiment_jobs
                        SET current_trial=%s, current_model=%s, best_utility=%s, heartbeat_at=now()
                        WHERE owner_name=%s AND experiment_id=%s
                        """,
                        (trial['trial'], trial['model'], best_utility, owner, exp_id),
                    )

            def should_cancel() -> bool:
                with conn.transaction():
                    database.workspace(conn, owner)
                    flag = conn.execute(
                        'SELECT cancel_requested FROM experiment_jobs WHERE owner_name=%s AND experiment_id=%s',
                        (owner, exp_id),
                    ).fetchone()
                    return bool(flag and flag[0])

            model, report = search.run(frame, job['target'], options, on_trial=on_trial, should_cancel=should_cancel)
            with conn.transaction():
                database.workspace(conn, owner)
                existing_row = conn.execute(
                    'SELECT report FROM experiments WHERE owner_name=%s AND id=%s', (owner, exp_id)
                ).fetchone()
                header = existing_row[0] if existing_row else {}
            report.update(header)

            joblib.dump(model, model_path)
            checksum = sha256()
            with model_path.open('rb') as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b''):
                    checksum.update(block)
            database.finish(conn, owner, report, model_path, checksum.hexdigest())
            with conn.transaction():
                database.workspace(conn, owner)
                conn.execute(
                    "UPDATE experiment_jobs SET status='completed', finished_at=now(), "
                    "heartbeat_at=now() WHERE owner_name=%s AND experiment_id=%s",
                    (owner, exp_id),
                )
            logger.info('Completed ML job', extra={'extra_fields': {'experiment_id': exp_id, 'worker_id': wid}})
            return 'completed'

        except search.ExperimentCancelled:
            model_path.unlink(missing_ok=True)
            with conn.transaction():
                database.workspace(conn, owner)
                conn.execute(
                    "UPDATE experiments SET status='cancelled', finished_at=now(), "
                    "failure_reason='Cancelled by user.' "
                    "WHERE owner_name=%s AND id=%s AND status IN ('pending','queued','running')",
                    (owner, exp_id),
                )
                conn.execute(
                    "UPDATE experiment_jobs SET status='cancelled', finished_at=now(), "
                    "error_message='Cancelled by user.' WHERE owner_name=%s AND experiment_id=%s",
                    (owner, exp_id),
                )
            logger.info('Cancelled ML job', extra={'extra_fields': {'experiment_id': exp_id}})
            return 'cancelled'

        except Exception as exc:
            model_path.unlink(missing_ok=True)
            reason = str(exc)[:500] if isinstance(exc, ValueError) else 'Training stopped due to a processing error.'
            can_retry = not isinstance(exc, ValueError) and job['attempts'] < job['max_attempts']
            if not isinstance(exc, ValueError):
                logger.exception('ML job failed', extra={'extra_fields': {'experiment_id': exp_id, 'attempt': job['attempts']}})
            with conn.transaction():
                database.workspace(conn, owner)
                if can_retry:
                    conn.execute(
                        "UPDATE experiment_jobs SET status='queued', error_message=%s, heartbeat_at=now() "
                        "WHERE owner_name=%s AND experiment_id=%s",
                        (reason, owner, exp_id),
                    )
                    conn.execute(
                        "UPDATE experiments SET status='queued' "
                        "WHERE owner_name=%s AND id=%s AND status='running'",
                        (owner, exp_id),
                    )
                else:
                    conn.execute(
                        "UPDATE experiments SET status='failed', finished_at=now(), failure_reason=%s "
                        "WHERE owner_name=%s AND id=%s AND status IN ('pending','queued','running')",
                        (reason, owner, exp_id),
                    )
                    conn.execute(
                        "UPDATE experiment_jobs SET status='failed', finished_at=now(), error_message=%s "
                        "WHERE owner_name=%s AND experiment_id=%s",
                        (reason, owner, exp_id),
                    )
            return 'queued' if can_retry else 'failed'
        finally:
            conn.execute('SELECT pg_advisory_unlock(hashtextextended(%s,0))', (exp_id,))


def run_single_job(experiment_id: str | None = None, worker_id: str | None = None) -> str | None:
    wid = worker_id or default_worker_id()
    with database.connect() as conn:
        job = _claim_job(conn, wid, experiment_id=experiment_id)
    if not job:
        return None
    return execute_job(job, worker_id=wid)


def recover_stale_jobs(stale_seconds: int = 90) -> int:
    """Requeue running jobs whose workers stopped heartbeats; fail jobs after max attempts."""
    requeued = 0
    with database.connect() as conn:
        with conn.transaction():
            rows = conn.execute(
                """
                SELECT j.experiment_id, j.owner_name, j.attempts, j.max_attempts
                FROM experiment_jobs j
                WHERE j.status='running'
                  AND j.heartbeat_at IS NOT NULL
                  AND j.heartbeat_at < clock_timestamp() - (%s * interval '1 second')
                """,
                (stale_seconds,),
            ).fetchall()
            for experiment_id, owner, attempts, max_attempts in rows:
                database.workspace(conn, owner)
                if attempts < max_attempts:
                    conn.execute(
                        "UPDATE experiment_jobs SET status='queued', error_message='Worker heartbeat lost; job requeued.', "
                        "heartbeat_at=now(), worker_id=NULL WHERE owner_name=%s AND experiment_id=%s",
                        (owner, experiment_id),
                    )
                    conn.execute(
                        "UPDATE experiments SET status='queued', failure_reason=NULL "
                        "WHERE owner_name=%s AND id=%s AND status='running'",
                        (owner, experiment_id),
                    )
                    requeued += 1
                else:
                    conn.execute(
                        "UPDATE experiment_jobs SET status='failed', finished_at=now(), "
                        "error_message='Worker heartbeat lost after maximum attempts.' "
                        "WHERE owner_name=%s AND experiment_id=%s",
                        (owner, experiment_id),
                    )
                    conn.execute(
                        "UPDATE experiments SET status='failed', finished_at=now(), "
                        "failure_reason='Worker heartbeat lost after maximum attempts.' "
                        "WHERE owner_name=%s AND id=%s",
                        (owner, experiment_id),
                    )
    if requeued:
        logger.warning('Requeued stale ML jobs', extra={'extra_fields': {'count': requeued}})
    return requeued


def spawn_embedded_job(experiment_id: str) -> threading.Thread:
    thread = threading.Thread(
        target=run_single_job,
        args=(experiment_id,),
        kwargs={'worker_id': f'embedded-{default_worker_id()}'},
        daemon=True,
        name=f'ml-job-{experiment_id[:8]}',
    )
    thread.start()
    return thread


def get_job_status(experiment_id: str, owner: str) -> dict | None:
    with database.connect() as conn:
        database.workspace(conn, owner)
        exp = conn.execute(
            """
            SELECT status, report, failure_reason, created_at, started_at, finished_at
            FROM experiments WHERE id=%s AND owner_name IS NOT DISTINCT FROM %s
            """,
            (experiment_id, owner),
        ).fetchone()
        if not exp:
            return None
        status, report, failure_reason, created_at, started_at, finished_at = exp
        job = conn.execute(
            """
            SELECT worker_id, current_trial, total_trials, current_model, best_utility,
                   cancel_requested, attempts, max_attempts, error_message, heartbeat_at
            FROM experiment_jobs WHERE owner_name=%s AND experiment_id=%s
            """,
            (owner, experiment_id),
        ).fetchone()
        trials = [
            row[0]
            for row in conn.execute(
                'SELECT result FROM trials WHERE owner_name=%s AND experiment_id=%s ORDER BY trial_number ASC',
                (owner, experiment_id),
            )
        ]

    payload = {
        'id': str(experiment_id),
        'status': status,
        'failure_reason': failure_reason,
        'created_at': created_at.isoformat() if created_at else None,
        'started_at': started_at.isoformat() if started_at else None,
        'finished_at': finished_at.isoformat() if finished_at else None,
        'current_trial': len(trials),
        'total_trials': (report or {}).get('options', {}).get('trials', len(trials)),
        'current_model': trials[-1]['model'] if trials else None,
        'best_utility': max((t['utility'] for t in trials), default=None),
        'trials': trials,
        'cancel_requested': False,
        'worker_id': None,
        'report': report if status == 'completed' else None,
    }
    if job:
        (worker_id, current_trial, total_trials, current_model, best_utility,
         cancel_requested, attempts, max_attempts, error_message, heartbeat_at) = job
        payload.update(
            worker_id=worker_id,
            current_trial=current_trial,
            total_trials=total_trials,
            current_model=current_model,
            best_utility=best_utility,
            cancel_requested=cancel_requested,
            attempts=attempts,
            max_attempts=max_attempts,
            error_message=error_message,
            heartbeat_at=heartbeat_at.isoformat() if heartbeat_at else None,
        )
    total = payload['total_trials'] or 0
    if status == 'completed':
        payload['progress_percent'] = 100
    elif total > 0:
        payload['progress_percent'] = min(99, int((payload['current_trial'] / total) * 100))
    else:
        payload['progress_percent'] = 0
    return payload


def request_cancel(experiment_id: str, owner: str) -> dict | None:
    with database.connect() as conn:
        with conn.transaction():
            database.workspace(conn, owner)
            row = conn.execute(
                'SELECT status FROM experiments WHERE id=%s AND owner_name IS NOT DISTINCT FROM %s FOR UPDATE',
                (experiment_id, owner),
            ).fetchone()
            if not row:
                return None
            current_status = row[0]
            if current_status in ('completed', 'failed', 'cancelled'):
                return {'id': str(experiment_id), 'status': current_status, 'cancel_requested': False}
            if current_status in ('pending', 'queued'):
                conn.execute(
                    "UPDATE experiments SET status='cancelled', finished_at=now(), "
                    "failure_reason='Cancelled by user.' WHERE owner_name=%s AND id=%s",
                    (owner, experiment_id),
                )
                conn.execute(
                    "UPDATE experiment_jobs SET status='cancelled', cancel_requested=true, "
                    "finished_at=now(), error_message='Cancelled by user.' "
                    "WHERE owner_name=%s AND experiment_id=%s",
                    (owner, experiment_id),
                )
                return {'id': str(experiment_id), 'status': 'cancelled', 'cancel_requested': True}
            conn.execute(
                'UPDATE experiment_jobs SET cancel_requested=true WHERE owner_name=%s AND experiment_id=%s',
                (owner, experiment_id),
            )
            return {'id': str(experiment_id), 'status': current_status, 'cancel_requested': True}
