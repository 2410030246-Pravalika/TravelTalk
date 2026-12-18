from contextlib import asynccontextmanager
import logging
import time
import traceback

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import settings
from app.routers import auth, library, profile, translation
from app.services.ai import warmup_ai_client

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    warmup_ai_client()
    yield


app = FastAPI(
    title="TravelTalk API",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def set_security_headers(request: Request, call_next):
    started_at = time.perf_counter()
    response = await call_next(request)
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    duration_ms = round((time.perf_counter() - started_at) * 1000)
    if duration_ms >= 1000:
        logger.warning(
            "Slow HTTP %s %s (status=%s, duration_ms=%s).",
            request.method,
            request.url.path,
            response.status_code,
            duration_ms,
        )
    return response


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_request: Request, exc: StarletteHTTPException):
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
    return JSONResponse(status_code=exc.status_code, content={"error": detail}, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_request: Request, exc: RequestValidationError):
    details = exc.errors()
    message = details[0].get("msg", "Invalid request.") if details else "Invalid request."
    if message.startswith("Value error, "):
        message = message.removeprefix("Value error, ")
    return JSONResponse(status_code=422, content={"error": message})


@app.exception_handler(PyMongoError)
async def database_exception_handler(_request: Request, exc: PyMongoError):
    logger.warning("Database operation failed (%s).", type(exc).__name__)
    return JSONResponse(
        status_code=503,
        content={"error": "The database is temporarily unavailable. Please try again shortly."},
    )


@app.exception_handler(Exception)
async def unexpected_exception_handler(request: Request, exc: Exception):
    logger.error(
        "Unhandled %s request to %s (%s)\nStack trace:\n%s",
        request.method,
        request.url.path,
        type(exc).__name__,
        "".join(traceback.format_tb(exc.__traceback__)),
    )
    return JSONResponse(status_code=500, content={"error": "An unexpected server error occurred."})


@app.get("/api/health")
def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(library.router)
app.include_router(translation.router)
