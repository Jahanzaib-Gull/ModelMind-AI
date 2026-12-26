import json
import logging

import pytest
from fastapi import HTTPException

from app.core.logging_config import StructuredFormatter
from app.core.rate_limit import SlidingWindowRateLimiter
from app.services.storage import LocalStorageBackend, S3StorageBackend


def test_local_storage_lifecycle(tmp_path):
    store = LocalStorageBackend(root=tmp_path)
    key, size, digest = store.save_bytes('datasets', 'sample.csv', b'a,b\n1,2\n')
    assert size == 8
    assert len(digest) == 64
    assert store.exists('datasets', 'sample.csv')
    assert 'sample.csv' in store.list_keys('datasets')
    assert store.delete('datasets', 'sample.csv')
    assert not store.exists('datasets', 'sample.csv')


def test_local_storage_blocks_path_traversal(tmp_path):
    store = LocalStorageBackend(root=tmp_path)
    with pytest.raises(ValueError):
        store.resolve_path('models', '../secret.txt')
    with pytest.raises(ValueError):
        store.resolve_path('invalid_category', 'a.bin')


def test_s3_storage_requires_bucket():
    with pytest.raises(ValueError, match='AWS_S3_BUCKET'):
        S3StorageBackend('')


def test_rate_limiter_blocks_excess_requests():
    limiter = SlidingWindowRateLimiter(max_requests=2, window_seconds=60)
    limiter.check('ip:user')
    limiter.check('ip:user')
    with pytest.raises(HTTPException) as exc:
        limiter.check('ip:user')
    assert exc.value.status_code == 429


def test_structured_formatter_redacts_secrets():
    formatter = StructuredFormatter()
    record = logging.LogRecord(
        name='modelmind.test',
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg='auth event',
        args=(),
        exc_info=None,
    )
    record.extra_fields = {'username': 'alice', 'password': 'super-secret-password', 'token': 'abc'}
    parsed = json.loads(formatter.format(record))
    assert parsed['username'] == 'alice'
    assert parsed['password'] == '[REDACTED]'
    assert parsed['token'] == '[REDACTED]'
