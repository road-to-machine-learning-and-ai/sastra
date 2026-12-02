"""CAMBO AI — FastAPI Backend."""
import hmac
import ipaddress
import logging
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from contextlib import asynccontextmanager

from config import settings
from routes import chat, health, documents, tools, auth, admin, agent, workspace, news, demo, learning, code_lab
from services.telemetry_service import telemetry_service

#Implementation granfana
from fastapi import Depends, Header,HTTPException,status
from prometheus_fastapi_instrumentator import Instrumentator
import asyncio

import contextvars

request_id_ctx: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")

_old_factory = logging.getLogRecordFactory()

def _record_factory(*args, **kwargs):
    record = _old_factory(*args, **kwargs)
    record.request_id = request_id_ctx.get("-")
    return record

logging.setLogRecordFactory(_record_factory)

logging.basicConfig(
    level=logging.DEBUG if settings.debug else logging.INFO,
    format="%(asctime)s %(levelname)s [%(request_id)s] %(name)s: %(message)s",
)
logger = logging.getLogger("cambo")

def client_ip(request: Request) -> str:
    """Rate-limit key: the real client IP.

    Behind the frontend/admin nginx proxy every request arrives from a private
    Docker address, which would make all users share one rate-limit bucket. Only
    in that case trust the X-Real-IP header nginx sets; a direct public client
    can't spoof its key this way.
    """
    peer = get_remote_address(request)
    try:
        if ipaddress.ip_address(peer).is_private:
            forwarded = request.headers.get("x-real-ip", "").strip()
            if forwarded:
                return forwarded
    except ValueError:
        pass
    return peer


# Per-IP rate limiting for chat/upload endpoints.
limiter = Limiter(key_func=client_ip, default_limits=[f"{settings.rate_limit_per_minute}/minute"])


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting %s v%s", settings.app_name, settings.app_version)
    logger.info("Model: %s | RAG dir: %s | Embedding model: %s",
                settings.gemini_model, settings.rag_dir_path, settings.embedding_model)
    # Warm up embeddings non-blocking in threadpool
    from fastapi.concurrency import run_in_threadpool
    from services.embeddings import warm_up
    from database.session import init_db
    try:
        await init_db()
    except Exception as e:
        # Users and chats live only in Postgres: refuse to start rather than run
        # in a state where nobody can sign in.
        logger.critical(
            "Database unavailable (%s). Check DATABASE_URL in backend/.env and that "
            "Postgres is running (`docker compose up -d postgres`).", e,
        )
        raise
    try:
        # Transcriptions run in this process, so none survive a restart.
        from services.workspace_store import workspace_repo
        interrupted = await workspace_repo.fail_interrupted()
        if interrupted:
            logger.warning("Marked %d interrupted workspace transcription(s) as failed.", interrupted)
    except Exception as e:
        logger.error("Could not check for interrupted workspace transcriptions: %s", e)
    try:
        await run_in_threadpool(warm_up)
        logger.info("Database & RAG Embedding model ready.")
    except Exception as e:
        logger.warning("RAG embedding warmup deferred: %s", e)

    # Agent mode: open the configured workspace, if any.
    if settings.agent_enabled:
        logger.warning(
            "AGENT MODE IS ENABLED — this backend can read local files and execute "
            "commands. Never expose it on a public network."
        )
        if settings.agent_workspace_root:
            try:
                from services.agent import set_workspace
                ws = set_workspace(settings.agent_workspace_root)
                logger.info("Agent workspace: %s", ws.root)
            except Exception as e:
                logger.error("Could not open agent workspace: %s", e)

    yield
    logger.info("Shutting down %s", settings.app_name)


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="AI assistant powered by Google Gemini for Cambodia's tech ecosystem — "
                "with multimodal input, RAG over documents, and function calling.",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)
cors_origins = settings.origins_list
cors_regex = getattr(settings, "cors_origin_regex", None)
if cors_origins == ["*"]:
    cors_origins = []
    cors_regex = r".*"

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=cors_regex or None,
    # Auth uses bearer tokens in the Authorization header, never cookies, so
    # browsers don't need to send credentials cross-origin.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Request-ID + timing middleware (structured logging) ---
@app.middleware("http")
async def request_context(request: Request, call_next):
    rid = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:16]
    request.state.request_id = rid
    token = request_id_ctx.set(rid)
    start = time.perf_counter()
    response = None
    try:
        response = await call_next(request)
    finally:
        request_id_ctx.reset(token)
        elapsed = (time.perf_counter() - start) * 1000
        if response is not None:
            response.headers["X-Request-ID"] = rid
            response.headers["X-Process-Time-Ms"] = f"{elapsed:.1f}"
            logger.info("%s %s -> %d (%.1fms)",
                        request.method, request.url.path, response.status_code, elapsed)
            # Log telemetry for non-health requests
            if not request.url.path.startswith("/health") and not request.url.path.startswith("/docs"):
                telemetry_service.record_activity(
                    action=f"{request.method} {request.url.path}",
                    status_code=response.status_code,
                    latency_ms=elapsed,
                    tokens_est=int(elapsed * 1.5),
                )
                asyncio.create_task(telemetry_service.record_activity_db(
                    action=f"{request.method} {request.url.path}",
                    status_code=response.status_code,
                    latency_ms=elapsed,
                    tokens_est=int(elapsed * 1.5),
                ))

        else:
            logger.warning("%s %s failed after %.1fms",
                           request.method, request.url.path, elapsed)
    return response


@app.exception_handler(RateLimitExceeded)
async def _rl_handler(request: Request, exc: RateLimitExceeded):
    from fastapi.responses import JSONResponse
    return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded. Slow down a bit."})

# Implement metrics 
def require_metrics_token(authorization: str | None = Header(None)) ->None:
    """ Guards GET /metrics with a static bearer token - Prometheus scraps this on a schedule, it isn't a user session. No-op if METRICS_TOKEN is unset (fine for local dev; set one before this is reachable beyond localhost). """
    if not settings.metrics_token:
        return 
    if not hmac.compare_digest(authorization or "", f"Bearer {settings.metrics_token}"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or missing metrics token")

# GET /metrics -per-route request-duration histograms + scraped by 
# monitoring/ prometheus/prometheus.yml's `cambo-backend`
# should_ignore_untemplated=True so unmatched paths (bot scans, typo'd URLs)
# don't each become their own high-cardinality metric label.abs


Instrumentator(should_ignore_untemplated=True).instrument(app).expose(app, endpoint="/metrics", include_in_schema=False, dependencies=[Depends(require_metrics_token)])

# Generated images (written by services/image_service.py) are served from here
# so they also work in Docker, where the frontend container can't see them.
app.mount("/generated", StaticFiles(directory=settings.generated_images_path), name="generated")


# Mount routes
app.include_router(health.router)
app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(chat.router)
app.include_router(documents.router)
app.include_router(tools.router)
app.include_router(agent.router)
app.include_router(workspace.router)
app.include_router(news.router)
app.include_router(demo.router)
app.include_router(learning.router)
app.include_router(code_lab.router)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app:app",
        host="0.0.0.0",
        port=8001,
        reload=settings.debug,
        reload_excludes=["data/*", "*.json", "*.log"],
    )
