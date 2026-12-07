"""
backend.main — FastAPI application entry point.

Phase 6 (CLAUDE.md Steps 22–25):
  Mounts routers for all five data endpoint groups plus auth (Story #89).
  All data endpoints require authentication before serving data (Step 24) —
  each router declares dependencies=[Depends(get_current_user)] itself (see
  backend/deps.py), so this file just includes them.
  Architecture boundary: this process reads from Supabase only.
    It does NOT import the analytics package.

Auth: JWT via Authorization: Bearer <token>, issued by POST /auth/login and
verified in backend/deps.py:get_current_user against the Users table
(bcrypt password hashes). Replaces the earlier static X-API-Key scheme.

CORS: the frontend (Vite dev server) runs on a different origin than this
API, so without CORS headers the browser blocks every request before it
even reaches a router - it fails client-side as a generic network error,
not as an HTTP error status. CORS_ALLOWED_ORIGINS in .env overrides the
default dev-server origins for staging/prod.
"""
from __future__ import annotations

import os

# One BLAS thread, set before anything here imports numpy: OpenBLAS starts one thread per visible core in every process that loads numpy or
# scipy, and a hosted container can see many more cores than it may use (Render's 0.5 CPU plan). In a 512 MB Linux container this API and the
# month load it starts (its children inherit the environment, monthly_batch.plain_env) held about 10 MB less with it, and the load wrote the same
# rows to the last digit (2026-11-29, local/infra_capacity_2026-11-29/mem). A value set in the environment wins.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import logging
import threading
import time
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Query
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from backend import mailer
from backend.api_errors import ApiError, api_error_handler
from backend.client_ip import RealClientIPMiddleware
from backend.error_redaction import validation_error_handler
from backend.deps import check_db_connection, get_db
from backend.input_guard import InputGuardMiddleware
from backend.practice_copy import GENERATED_HEADER, LABEL_HEADER, PRACTICE_NOTE, PracticeBodyLabel
from backend.security_headers import SecurityHeadersMiddleware
from backend.startup_checks import validate_secrets
from backend.routers import (
    abc, audit_log, auth, category_trends, dashboard, dashboard_range, data_mode, decomposition, demo, forecast, fsn,
    inventory, monthly_batch, notifications, pareto, permissions, policy_comparison, recommendations, reorder_approval, reorder_requests,
    segment, sku, summary_v2, two_factor, users,
    dec7,
)

logger = logging.getLogger(__name__)

load_dotenv(override=False)

_DEFAULT_ALLOWED_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
_allowed_origins = [
    origin.strip()
    for origin in os.environ.get("CORS_ALLOWED_ORIGINS", _DEFAULT_ALLOWED_ORIGINS).split(",")
    if origin.strip()
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Fails the server boot immediately if SUPABASE_DB_URL is missing or
    unreachable, instead of letting that surface later as a confusing
    error on whatever request happens to hit the DB first.

    Skipped when get_db is overridden (tests/backend/*.py all do this via
    app.dependency_overrides to inject a FakeSession) — in that mode the
    real engine is never touched by any request either, so checking it
    would just fail the test suite against a DB it was never going to use.
    """
    validate_secrets()  # G8: a weak JWT_SECRET_KEY in production or a malformed MFA key stops the boot
    mailer.warn_if_frontend_url_unset()
    if get_db in app.dependency_overrides:
        logger.info("get_db is overridden (test/mock mode) — skipping startup DB connectivity check.")
    else:
        try:
            check_db_connection()
        except Exception:
            logger.exception("Startup DB connectivity check failed — refusing to start.")
            raise
        logger.info("Startup DB connectivity check passed.")
    yield


# APP_ENV=production hides the interactive docs (/docs, /redoc) and the
# /openapi.json map of every route: useful on a laptop, only a map for
# strangers on a public server. Every route still needs a token either way.
_SHOW_DOCS = os.environ.get("APP_ENV", "").strip().lower() != "production"

app = FastAPI(
    title="SSM Decision Support Dashboard API",
    description="Read-only API over Supabase-stored ETL/ABC/MA3-forecast/LP pipeline outputs.",
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/docs" if _SHOW_DOCS else None,
    redoc_url="/redoc" if _SHOW_DOCS else None,
    openapi_url="/openapi.json" if _SHOW_DOCS else None,
)

# Innermost of all, inside gzip, so it reads the answer before compression. Never on the deployed API (backend/practice_copy.py).
if monthly_batch.on_practice_copy():
    app.add_middleware(PracticeBodyLabel)
else:   # every other database (live included): it acts only while the DATA holds generated sales, and is out of the way otherwise
    app.add_middleware(PracticeBodyLabel, data_keyed=True)
# Registered first of the rest, so innermost: CORS and gzip still wrap what it answers. NUL characters and JSON NaN/Infinity
# are refused with a 400 instead of reaching Postgres, bcrypt or the error encoder (backend/input_guard.py).
app.add_middleware(InputGuardMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[LABEL_HEADER, GENERATED_HEADER],   # the page's banner reads it from another origin
)
# On Render, request.client becomes the visitor's real IP (Cloudflare's
# CF-Connecting-IP) instead of a forwarded address the visitor can set; the
# per-IP sign-in limits depend on it. See backend/client_ip.py.
app.add_middleware(RealClientIPMiddleware)
# Browser-enforced response headers (backend/security_headers.py); HSTS only where APP_ENV=production.
app.add_middleware(SecurityHeadersMiddleware, hsts=not _SHOW_DOCS)
# GET /sku is ~0.94 MB of JSON (2,783 rows) but ~0.057 MB gzipped, measured
# 2026-10-07; added last so it wraps the other middleware. Only applies when
# the client sends Accept-Encoding: gzip; bodies under 1000 bytes are left alone.
app.add_middleware(GZipMiddleware, minimum_size=1000)

# The permissions contract's error body: {"detail": <sentence>, "code": ...}
# (backend/api_errors.py).
app.add_exception_handler(ApiError, api_error_handler)
# 422 without the values of password/token/secret/key fields (backend/error_redaction.py).
app.add_exception_handler(RequestValidationError, validation_error_handler)

app.include_router(auth.router)
app.include_router(two_factor.router)
app.include_router(users.router)
app.include_router(permissions.router)
app.include_router(inventory.router)
app.include_router(forecast.router)
app.include_router(recommendations.router)
app.include_router(reorder_approval.router)
app.include_router(reorder_requests.router)
app.include_router(notifications.router)  # the bell (migration 0071, 2026-10-28)
app.include_router(abc.router)
app.include_router(dashboard.router)
app.include_router(dashboard_range.router)
app.include_router(sku.router)
app.include_router(audit_log.router)
app.include_router(segment.router)
app.include_router(policy_comparison.router)
app.include_router(fsn.router)
app.include_router(pareto.router)
app.include_router(decomposition.router)
app.include_router(category_trends.router)
app.include_router(data_mode.router)
app.include_router(demo.router)
app.include_router(summary_v2.router)   # 2026-11-30: the rebuilt Summary page's routes (docs/API_SUMMARY_V2.md)
app.include_router(dec7.router)         # 2026-12-08: the adviser's Dec 7 revisions, new read routes only
# Always mounted (2026-11-06): Data Management is the one way in, and who may load or roll back a month is decided by permissions, not by a startup flag.
# The practice mode (MONTHLY_BATCH_ENABLED on the local throwaway server) is unchanged; see backend/routers/monthly_batch.py.
app.include_router(monthly_batch.router)

if monthly_batch.on_practice_copy():   # never the deployed API: it is not connected to ssm_practice
    @app.middleware("http")
    async def practice_copy_gate(request, call_next):
        refusal = monthly_batch.practice_copy_refusal(request.url.path)
        if refusal:
            return JSONResponse(refusal, status_code=409)
        response = await call_next(request)
        response.headers[LABEL_HEADER] = PRACTICE_NOTE
        return response


_DB_PROBE_TTL_SECONDS = 15
_db_probe: dict = {"at": float("-inf"), "ok": True}   # -inf: the first call always probes, whatever the host's uptime
_db_probe_lock = threading.Lock()


def _database_answers() -> bool:
    """One trivial query on the read pool, remembered for _DB_PROBE_TTL_SECONDS: the route is public, so strangers
    hammering it must not open a connection each. Never raises."""
    now = time.monotonic()
    with _db_probe_lock:
        if now - _db_probe["at"] < _DB_PROBE_TTL_SECONDS:
            return bool(_db_probe["ok"])
        # One caller probes; the others read the last answer until it lands. Stamped BEFORE the probe, so a database that
        # hangs (connect_timeout 10 s) does not start one probe, and hold one thread, per request after the TTL.
        _db_probe["at"] = now
    ok = False
    for attempt in (1, 2):
        # Twice: the read pool does not pre-ping (deps._get_read_engine), so one silently dropped pooled connection fails the
        # first try while the database is up. The retry takes a fresh one; "unreachable" needs both to fail.
        try:
            from sqlalchemy import text as _text
            from backend.deps import _get_read_engine
            with _get_read_engine().connect() as conn:
                conn.execute(_text("SELECT 1"))
            ok = True
            break
        except Exception:  # noqa: BLE001 - any failure to answer is "unreachable"; nothing about it is shown to the caller
            logger.warning("Status check: the database did not answer (try %s of 2).", attempt, exc_info=True)
    with _db_probe_lock:
        _db_probe["at"], _db_probe["ok"] = time.monotonic(), ok
    return ok


@app.get("/health", tags=["health"])
@app.get("/status", tags=["health"])
def health(db: int = Query(default=0, ge=0, le=1)) -> dict[str, str]:
    """Unauthenticated liveness check — deliberately outside every
    router's get_current_user dependency so uptime monitoring doesn't
    need an API key. Only confirms the process is up, not that Supabase
    is reachable (see the `lifespan` startup check above for that).

    Two paths, same check: Render's health check uses /health; the
    sidebar's status light uses /status, because EasyPrivacy (Brave
    Shields, uBlock Origin, AdBlock) blocks ||onrender.com/health, which
    showed SYS OFFLINE in those browsers while the app itself worked.

    `commit` (2026-11-17): the git commit this process was built from, from Render's RENDER_GIT_COMMIT (set on every Render
    build), else "unknown". Nothing checked which commit the deployed API runs (on 2026-11-06 it was an older build than the
    branch it was said to deploy); compare it with `git rev-parse team/kelvin-be`. A commit id is not a secret: the repo is public."""
    commit = (os.environ.get("RENDER_GIT_COMMIT") or "").strip()
    answer = {"status": "ok", "commit": commit[:12] if commit else "unknown"}
    if db == 1:
        # Only when asked (the sidebar's light does, since 2026-11-18): the process being up said nothing about the database,
        # so the light stayed green with Supabase down. Still HTTP 200, so the login page's wake check is not affected.
        answer["database"] = "ok" if _database_answers() else "unreachable"
    return answer
