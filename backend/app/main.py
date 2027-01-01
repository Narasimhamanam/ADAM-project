"""
ADAM-1 Enhanced — FastAPI Application Entry Point
==================================================
This module bootstraps the FastAPI application:
  - CORS middleware
  - Router registration
  - Database initialization on startup
  - Structured logging
  - Global exception handlers
"""
from __future__ import annotations

import asyncio
import time
from contextlib import asynccontextmanager
from typing import AsyncGenerator, Optional

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.core.delivery import CompressReplies, cache_rule
from app.core.logging import configure_logging, get_logger
from app.database import initialize_with_backoff, engine
from app.routers import causal
from app.routers import answers, reports, health, system, datasets, ml, ai, trajectory, research

# ---------------------------------------------------------------------------
# Bootstrap logging before anything else
# ---------------------------------------------------------------------------
configure_logging()
logger = get_logger(__name__)
settings = get_settings()


# ---------------------------------------------------------------------------
# Background Ingestion Management
# ---------------------------------------------------------------------------
_ingestion_lock = asyncio.Lock()
_ingestion_task: Optional[asyncio.Task] = None
_prewarm_task: Optional[asyncio.Task] = None
_literature_task: Optional[asyncio.Task] = None


async def run_background_ingestion() -> None:
    """Safely execute the dataset ingestion pipeline in the background without blocking server startup."""
    if _ingestion_lock.locked():
        logger.info("Ingestion pipeline is already running in background — skipping duplicate trigger")
        return

    async with _ingestion_lock:
        from app.database import AsyncSessionLocal
        from app.ingestion.pipeline import execute_ingestion_pipeline

        try:
            logger.info("Starting background dataset ingestion pipeline...")
            async with AsyncSessionLocal() as session:
                results = await execute_ingestion_pipeline(session)
                logger.info("Background dataset ingestion pipeline completed successfully", results=results)
        except Exception as exc:
            logger.error("Background dataset ingestion failed", error=str(exc), exc_info=True)



async def _initialize_and_ingest() -> None:
    if await initialize_with_backoff():
        await run_background_ingestion()


async def _warm_literature() -> None:
    from app.rag.versioned_evidence import warm
    await asyncio.to_thread(warm)


async def _prewarm_performance_cache() -> None:
    """
    Pre-warm the performance comparison cache on startup so the first user
    request for /api/ml/performance/comparison is served in < 10 ms.

    Runs both 'full_cohort' (seed 42) and 'paper_reconstructed' (seed 42)
    protocols in sequence. Uses asyncio.to_thread so blocking ML computation
    doesn't freeze the event loop.
    """
    try:
        from app.ml.performance import get_full_performance_comparison
        for protocol in ("full_cohort", "paper_reconstructed"):
            logger.info(f"Pre-warming performance cache", protocol=protocol)
            await asyncio.to_thread(
                get_full_performance_comparison,
                protocol=protocol,
                seed=42,
                force_refresh=False,  # Skip if disk cache already exists
            )
            logger.info(f"Performance cache ready", protocol=protocol)
    except Exception as exc:
        logger.warning("Performance cache pre-warming failed (non-fatal)", error=str(exc))


# ---------------------------------------------------------------------------
# Application lifespan
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Manage startup and shutdown lifecycle events."""
    global _ingestion_task, _prewarm_task, _literature_task
    # ── Startup ──────────────────────────────────────────────────────────
    logger.info(
        "Starting ADAM-1 Enhanced backend",
        version=settings.app_version,
        environment=settings.app_env,
    )
    # Optional storage must not delay the serving of file-backed research APIs.
    if settings.database_optional:
        _ingestion_task = asyncio.create_task(_initialize_and_ingest())
    else:
        if not await initialize_with_backoff():
            await engine.dispose()
            raise RuntimeError("Required database unavailable after startup retries")
        _ingestion_task = asyncio.create_task(run_background_ingestion())

    _literature_task = asyncio.create_task(_warm_literature())

    # Pre-warm performance cache so the first user page load is instant
    _prewarm_task = (asyncio.create_task(_prewarm_performance_cache())
                     if settings.prewarm_performance_cache else None)

    logger.info("FastAPI ready and listening on port immediately; background ingestion and cache pre-warming running")

    try:
        yield
    finally:
        await _shutdown_background_tasks()


async def _shutdown_background_tasks() -> None:
    # ── Shutdown ─────────────────────────────────────────────────────────
    logger.info("Shutting down ADAM-1 Enhanced backend")
    for task, name in [(_ingestion_task, "ingestion"), (_prewarm_task, "prewarm"), (_literature_task, "literature")]:
        if task and not task.done():
            logger.info(f"Cancelling background {name} task on shutdown")
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
    await engine.dispose()


# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------
app = FastAPI(
    title=settings.app_name,
    description=(
        "AI-Powered Alzheimer's Disease and Microbiome Research Platform. "
        "Phase 1: Backend foundation providing health, system info, and dataset endpoints."
    ),
    version=settings.app_version,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

# ---------------------------------------------------------------------------
# Compression and CORS
# ---------------------------------------------------------------------------
app.add_middleware(CompressReplies, minimum_size=1000)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "Retry-After"],
)

# ---------------------------------------------------------------------------
# Request timing and cache lifetime
# ---------------------------------------------------------------------------
@app.middleware("http")
async def add_delivery_headers(request: Request, call_next):
    """Add X-Process-Time, and a cache rule unless the route chose its own."""
    start = time.perf_counter()
    response = await call_next(request)
    elapsed = round((time.perf_counter() - start) * 1000, 2)
    response.headers["X-Process-Time"] = f"{elapsed}ms"
    path = request.url.path.removeprefix(settings.api_prefix)
    response.headers.setdefault("Cache-Control", cache_rule(request.method, path, response.status_code))
    return response


# ---------------------------------------------------------------------------
# Global exception handlers
# ---------------------------------------------------------------------------
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Catch-all exception handler — log and return structured error."""
    logger.error(
        "Unhandled exception",
        path=str(request.url),
        method=request.method,
        error=str(exc),
        exc_info=exc,
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "An internal server error occurred.",
            "path": str(request.url.path),
        },
    )


# ---------------------------------------------------------------------------
# Router registration
# ---------------------------------------------------------------------------
API_PREFIX = settings.api_prefix  # /api

app.include_router(answers.router, prefix=API_PREFIX)
app.include_router(reports.router, prefix=API_PREFIX)
app.include_router(health.router, prefix=API_PREFIX)
app.include_router(system.router, prefix=API_PREFIX)
app.include_router(datasets.router, prefix=API_PREFIX)
app.include_router(ml.router, prefix=API_PREFIX)
app.include_router(ai.router, prefix=API_PREFIX)
app.include_router(trajectory.router, prefix=API_PREFIX)
app.include_router(trajectory.subjects_router, prefix=API_PREFIX)
app.include_router(research.router, prefix=API_PREFIX)
app.include_router(causal.router, prefix=API_PREFIX)


# ---------------------------------------------------------------------------
# Root redirect
# ---------------------------------------------------------------------------
@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
async def root() -> dict:
    """Root endpoint — returns basic app identification. Supports HEAD for Render health probes."""
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "phase": "Phase 3 — Machine Learning & SHAP Explainability",
        "docs": "/docs",
        "health": f"{API_PREFIX}/health",
    }


@app.api_route("/health", methods=["GET", "HEAD"], include_in_schema=False)
async def root_health() -> dict:
    """Bare /health alias — used as Render's default healthCheckPath fallback."""
    return {"status": "ok"}
