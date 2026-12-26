"""Thread-safe sliding-window rate limiter for sensitive auth endpoints."""
from collections import defaultdict, deque
import os
import threading
import time
from fastapi import HTTPException


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                retry_after = max(1, int(bucket[0] + self.window_seconds - now) + 1)
                raise HTTPException(
                    status_code=429,
                    detail='Too many requests. Please wait before trying again.',
                    headers={'Retry-After': str(retry_after)},
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = SlidingWindowRateLimiter(
    max_requests=int(os.getenv('LOGIN_RATE_LIMIT', '10')),
    window_seconds=int(os.getenv('LOGIN_RATE_WINDOW_SECONDS', '60')),
)

register_limiter = SlidingWindowRateLimiter(
    max_requests=int(os.getenv('REGISTER_RATE_LIMIT', '5')),
    window_seconds=int(os.getenv('REGISTER_RATE_WINDOW_SECONDS', '60')),
)
