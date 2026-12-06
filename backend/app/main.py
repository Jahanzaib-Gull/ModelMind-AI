from contextlib import asynccontextmanager
import os

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .api.routes import router
from .api.accounts import router as accounts
from .api.admin import router as admin
from .core.database import initialize


@asynccontextmanager
async def lifespan(app):
    await run_in_threadpool(initialize)
    yield


app = FastAPI(title='ModelMind AI', lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[os.getenv('WEB_ORIGIN', 'http://localhost:3000')],
                   allow_credentials=True, allow_methods=['GET', 'POST'], allow_headers=['*'])
app.include_router(router)
app.include_router(accounts)
app.include_router(admin)


@app.exception_handler(ValueError)
async def bad_input(request: Request, exc: ValueError):
    return JSONResponse(status_code=422, content={'detail': str(exc)})

