"""Structured logging configuration with request-ID correlation and secret safety."""
from contextvars import ContextVar
import json
import logging
import os
import sys
from datetime import datetime, timezone

request_id_var: ContextVar[str] = ContextVar('request_id', default='-')

_SENSITIVE_KEYS = frozenset({'password', 'token', 'secret', 'cookie', 'authorization', 'modelmind_session'})


class StructuredFormatter(logging.Formatter):
    """Formats log records as single-line JSON for easy ingestion and debugging."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            'timestamp': datetime.now(timezone.utc).isoformat(),
            'level': record.levelname,
            'logger': record.name,
            'request_id': request_id_var.get('-'),
            'message': record.getMessage(),
        }
        extra = getattr(record, 'extra_fields', None)
        if isinstance(extra, dict):
            for key, value in extra.items():
                if key.lower() in _SENSITIVE_KEYS:
                    payload[key] = '[REDACTED]'
                else:
                    payload[key] = value
        if record.exc_info:
            payload['exception'] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def configure_logging() -> logging.Logger:
    level_name = os.getenv('LOG_LEVEL', 'INFO').upper()
    level = getattr(logging, level_name, logging.INFO)
    root = logging.getLogger('modelmind')
    if not root.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(StructuredFormatter())
        root.addHandler(handler)
    root.setLevel(level)
    root.propagate = False
    return root


def get_logger(name: str) -> logging.Logger:
    if not name.startswith('modelmind'):
        name = f'modelmind.{name}'
    return logging.getLogger(name)
