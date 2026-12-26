"""Artifact and dataset storage abstraction supporting local filesystem and future S3."""
from abc import ABC, abstractmethod
from hashlib import sha256
import os
from pathlib import Path
from tempfile import gettempdir
from uuid import UUID

BASE_ARTIFACTS_DIR = Path(os.getenv('ARTIFACTS_DIR', str(Path(__file__).resolve().parents[2] / 'artifacts'))).resolve()


def _safe_filename(name: str) -> str:
    # Reject any input that contains path separators or traversal sequences before cleaning.
    if '/' in name or '\\' in name or '..' in name:
        raise ValueError('Invalid artifact filename: path traversal detected.')
    cleaned = name.strip()
    if not cleaned or cleaned in {'.', '..'}:
        raise ValueError('Invalid artifact filename.')
    return cleaned


class StorageBackend(ABC):
    @abstractmethod
    def save_bytes(self, category: str, name: str, data: bytes) -> tuple[str, int, str]:
        """Persist bytes and return (relative_key, byte_size, sha256_hex)."""

    @abstractmethod
    def resolve_path(self, category: str, name: str) -> Path:
        """Return local filesystem path when supported."""

    @abstractmethod
    def exists(self, category: str, name: str) -> bool:
        """Check whether an object exists."""

    @abstractmethod
    def delete(self, category: str, name: str) -> bool:
        """Delete an object if present. Return True if removed."""

    @abstractmethod
    def list_keys(self, category: str) -> list[str]:
        """List stored object names inside a category."""


class LocalStorageBackend(StorageBackend):
    def __init__(self, root: Path = BASE_ARTIFACTS_DIR):
        self.root = root.resolve()

    def _category_dir(self, category: str) -> Path:
        allowed = {'models', 'datasets', 'exports'}
        if category not in allowed:
            raise ValueError(f'Unsupported storage category: {category}')
        target = (self.root if category == 'models' else self.root / category).resolve()
        target.mkdir(parents=True, exist_ok=True)
        return target

    def resolve_path(self, category: str, name: str) -> Path:
        directory = self._category_dir(category)
        safe = _safe_filename(name)
        candidate = (directory / safe).resolve()
        if candidate.parent != directory:
            raise ValueError('Path traversal detected in artifact path.')
        return candidate

    def save_bytes(self, category: str, name: str, data: bytes) -> tuple[str, int, str]:
        path = self.resolve_path(category, name)
        path.write_bytes(data)
        digest = sha256(data).hexdigest()
        return str(path.relative_to(self.root)).replace('\\', '/'), len(data), digest

    def exists(self, category: str, name: str) -> bool:
        return self.resolve_path(category, name).is_file()

    def delete(self, category: str, name: str) -> bool:
        path = self.resolve_path(category, name)
        if path.is_file():
            path.unlink()
            return True
        return False

    def list_keys(self, category: str) -> list[str]:
        directory = self._category_dir(category)
        return [
            item.name
            for item in directory.iterdir()
            if item.is_file()
        ]


class S3StorageBackend(StorageBackend):
    """S3/MinIO-compatible object storage backend."""

    def __init__(self, bucket: str, prefix: str = 'modelmind'):
        self.bucket = bucket
        self.prefix = prefix.strip('/')
        self.cache_dir = (Path(gettempdir()) / 'modelmind-artifacts').resolve()
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        if not bucket:
            raise ValueError('AWS_S3_BUCKET is required when STORAGE_BACKEND=s3.')
        try:
            import boto3
        except ImportError as exc:
            raise RuntimeError('boto3 is required for S3 storage.') from exc
        self.client = boto3.client(
            's3',
            endpoint_url=os.getenv('AWS_S3_ENDPOINT') or None,
            region_name=os.getenv('AWS_REGION') or os.getenv('AWS_DEFAULT_REGION') or None,
        )

    def _key(self, category: str, name: str) -> str:
        allowed = {'models', 'datasets', 'exports'}
        if category not in allowed:
            raise ValueError(f'Unsupported storage category: {category}')
        return f"{self.prefix}/{category}/{_safe_filename(name)}"

    def save_bytes(self, category: str, name: str, data: bytes) -> tuple[str, int, str]:
        key = self._key(category, name)
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data)
        digest = sha256(data).hexdigest()
        return key, len(data), digest

    def resolve_path(self, category: str, name: str) -> Path:
        key = self._key(category, name)
        category_dir = self.cache_dir / category
        category_dir.mkdir(parents=True, exist_ok=True)
        candidate = (category_dir / _safe_filename(name)).resolve()
        if candidate.parent != category_dir.resolve():
            raise ValueError('Path traversal detected in artifact path.')
        self.client.download_file(self.bucket, key, str(candidate))
        return candidate

    def exists(self, category: str, name: str) -> bool:
        key = self._key(category, name)
        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception as exc:
            error_code = str(getattr(exc, 'response', {}).get('Error', {}).get('Code', ''))
            if error_code in {'404', 'NoSuchKey', 'NotFound'}:
                return False
            raise

    def delete(self, category: str, name: str) -> bool:
        key = self._key(category, name)
        if not self.exists(category, name):
            return False
        self.client.delete_object(Bucket=self.bucket, Key=key)
        cached = self.cache_dir / category / _safe_filename(name)
        cached.unlink(missing_ok=True)
        return True

    def list_keys(self, category: str) -> list[str]:
        allowed = {'models', 'datasets', 'exports'}
        if category not in allowed:
            raise ValueError(f'Unsupported storage category: {category}')
        prefix = f'{self.prefix}/{category}/'
        keys: list[str] = []
        paginator = self.client.get_paginator('list_objects_v2')
        for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
            for item in page.get('Contents', []):
                key = item.get('Key', '')
                if key.startswith(prefix):
                    keys.append(key[len(prefix):])
        return keys


def get_storage() -> StorageBackend:
    backend = os.getenv('STORAGE_BACKEND', 'local').lower()
    if backend == 's3':
        bucket = os.getenv('AWS_S3_BUCKET', '')
        prefix = os.getenv('AWS_S3_PREFIX', 'modelmind')
        return S3StorageBackend(bucket, prefix)
    return LocalStorageBackend()


def model_filename(experiment_id: UUID | str) -> str:
    return f'{experiment_id}.joblib'


def export_filename(experiment_id: UUID | str) -> str:
    return f'{experiment_id}-report-v2.zip'


def dataset_filename(content_sha256: str) -> str:
    return f'{content_sha256}.csv'
