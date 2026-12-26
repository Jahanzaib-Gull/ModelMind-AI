"""Standalone ModelMind AI ML compute worker.

Polls PostgreSQL/Citus `experiment_jobs` independently of FastAPI and database
worker containers. Start with:
    python worker.py
"""
import os
import signal
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.core.database import close_pool, initialize
from app.core.logging_config import configure_logging, get_logger
from app.services.jobs import default_worker_id, recover_stale_jobs, run_single_job

configure_logging()
logger = get_logger('worker')
_running = True


def _stop_handler(signum, frame):
    global _running
    logger.info('Shutdown signal received; finishing current job', extra={'extra_fields': {'signal': signum}})
    _running = False


def main():
    signal.signal(signal.SIGINT, _stop_handler)
    signal.signal(signal.SIGTERM, _stop_handler)

    poll_seconds = float(os.getenv('WORKER_POLL_SECONDS', '1.5'))
    stale_seconds = int(os.getenv('WORKER_STALE_SECONDS', '90'))
    worker_id = os.getenv('WORKER_ID', default_worker_id())
    initialize()
    logger.info('ML compute worker started', extra={'extra_fields': {'worker_id': worker_id, 'poll_seconds': poll_seconds}})

    try:
        while _running:
            try:
                recover_stale_jobs(stale_seconds)
                status = run_single_job(worker_id=worker_id)
                if status is None:
                    time.sleep(poll_seconds)
            except Exception:
                logger.exception('Worker loop error', extra={'extra_fields': {'worker_id': worker_id}})
                time.sleep(poll_seconds * 2)
    finally:
        close_pool()
        logger.info('ML compute worker stopped', extra={'extra_fields': {'worker_id': worker_id}})


if __name__ == '__main__':
    main()
