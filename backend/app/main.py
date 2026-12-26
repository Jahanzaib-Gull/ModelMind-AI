from contextlib import asynccontextmanager
import os
import time
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .api.routes import router
from .api.accounts import router as accounts
from .api.admin import router as admin
from .core.database import close_pool, initialize
from .core.logging_config import configure_logging, get_logger, request_id_var

configure_logging()
logger = get_logger('main')


@asynccontextmanager
async def lifespan(app):
    await run_in_threadpool(initialize)
    logger.info('ModelMind AI API started')
    try:
        yield
    finally:
        await run_in_threadpool(close_pool)
        logger.info('ModelMind AI API stopped')


app = FastAPI(title='ModelMind AI', lifespan=lifespan)

origins = [o.strip() for o in os.getenv('WEB_ORIGIN', 'http://localhost:3000').split(',') if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allow_headers=['*'],
    expose_headers=['X-Request-ID'],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    return response


@app.middleware('http')
async def request_logging_middleware(request: Request, call_next):
    rid = request.headers.get('X-Request-ID') or str(uuid4())
    token = request_id_var.set(rid)
    start = time.perf_counter()
    try:
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        response.headers['X-Request-ID'] = rid
        if request.url.path != '/api/health':
            logger.info(
                'HTTP request',
                extra={
                    'extra_fields': {
                        'method': request.method,
                        'path': request.url.path,
                        'status_code': response.status_code,
                        'duration_ms': duration_ms,
                    }
                },
            )
        return response
    except Exception:
        logger.exception(
            'Unhandled request error',
            extra={'extra_fields': {'method': request.method, 'path': request.url.path}},
        )
        raise
    finally:
        request_id_var.reset(token)


app.include_router(router)
app.include_router(accounts)
app.include_router(admin)


@app.exception_handler(ValueError)
async def bad_input(request: Request, exc: ValueError):
    return JSONResponse(status_code=422, content={'detail': str(exc)})
