"""Artifact and dataset storage abstraction backed by the local filesystem."""
from abc import ABC, abstractmethod
from hashlib import sha256
import os
from pathlib import Path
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


def get_storage() -> StorageBackend:
    return LocalStorageBackend()


def model_filename(experiment_id: UUID | str) -> str:
    return f'{experiment_id}.joblib'


def export_filename(experiment_id: UUID | str) -> str:
    return f'{experiment_id}-report-v2.zip'


def dataset_filename(content_sha256: str) -> str:
    return f'{content_sha256}.csv'
