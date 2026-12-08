"""FastAPI application factory and start-up index build (PRD 5.1, 10)."""

from __future__ import annotations

import json
import logging
import threading
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from os import getenv
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from sortivra.ai.display_labels import DisplayLabels
from sortivra.ai.embeddings import create_adapter
from sortivra.ai.translator import Translator
from sortivra.api.deps import RateLimiter, Settings
from sortivra.api.errors import (
    ApiError,
    api_error_handler,
    http_error_handler,
    unhandled_error,
    validation_error_handler,
)
from sortivra.api.routes import MIN_CV_VOCABULARY_DF, Services, create_router
from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes
from sortivra.application.scoring import load_weights
from sortivra.domain.models import Job
from sortivra.domain.skills import LearnableSkills, SkillNormaliser
from sortivra.infrastructure.repositories.database import prepare_schema, session_factory
from sortivra.infrastructure.repositories.jobs import JobRepository

ROOT = Path(__file__).resolve().parents[3]
logger = logging.getLogger("sortivra")


def build_orchestrator(
    services: Services,
    settings: Settings,
    aliases: dict[str, str],
    weights: dict[str, float],
    version: str,
    jobs: list[Job] | None = None,
) -> None:
    """Rebuild all in-memory indexes from persisted records (they are never the only copy)."""
    with (services.job_sessions or services.sessions)() as session:  # type: ignore[operator]
        repository = JobRepository(session)
        loaded = jobs if jobs is not None else repository.load_jobs()
        matrix, adapter = None, None
        if settings.semantic_enabled and loaded and (adapter := create_adapter(settings.embedding_model)):
            ordered = sorted(job.job_id for job in loaded)
            matrix = repository.load_embedding_matrix(ordered, settings.embedding_model)
            adapter = adapter if matrix is not None else None
        if adapter is not None:
            try:  # load (and on first run download) the model now so no user request pays for it
                adapter.encode(["warm up"])
            except Exception:
                logger.exception("embedding model failed to load; semantic scoring disabled")
                adapter = None
        if settings.semantic_enabled and adapter is None:
            logger.warning("semantic scoring disabled: job embeddings missing or no backend installed; see README")
    indexes = RuntimeIndexes.build(loaded, matrix, aliases, version=f"jobs-{len(loaded)}")
    services.vocabulary = frozenset(skill for skill, df in indexes.skill_counts.items() if df >= MIN_CV_VOCABULARY_DF)
    config = json.loads((ROOT / "backend" / "config" / "not_learnable.json").read_text())
    learnable = LearnableSkills.from_config(config)
    services.orchestrator = MatchingOrchestrator(indexes, weights, version, adapter, learnable=learnable)
    logger.info("indexes ready: %d jobs", len(loaded))


def create_app(
    settings: Settings | None = None,
    database_url: str | None = None,
    jobs: list[Job] | None = None,
    background_load: bool = True,
) -> FastAPI:
    settings = settings or Settings.from_env()
    aliases = json.loads((ROOT / "backend" / "config" / "skill_aliases.json").read_text())
    version, weights = load_weights(ROOT / "backend" / "config" / "scoring_v1.json")
    sessions, engine = session_factory(database_url)
    prepare_schema(engine)
    # Optional split for hosts with an in-memory writable layer (Cloud Run): the large job catalogue is read from a
    # read-only file, so writing a run or a vote never copies it into memory. Unset = one database, as before.
    jobs_url = getenv("JOBS_DATABASE_URL")
    job_sessions = session_factory(jobs_url)[0] if jobs_url else None
    services = Services(
        SkillNormaliser(aliases),
        sessions,
        settings.admin_token,
        settings.embedding_model,
        RateLimiter(settings.rate_limit_per_minute),
        job_sessions=job_sessions,
    )
    services.labels = DisplayLabels.from_file(ROOT / "data" / "processed" / "display_en.json")
    if settings.translation_enabled:
        services.translator = Translator(ROOT / settings.translation_model_dir)

    def load() -> None:
        try:
            build_orchestrator(services, settings, aliases, weights, version, jobs)
        except Exception:
            logger.exception("index build failed")

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        # BACKGROUND_LOAD=false builds the indexes before the server accepts traffic: on Cloud Run the CPU is only
        # fully available during start-up (and requests), so a background build after start-up would crawl.
        if background_load and getenv("BACKGROUND_LOAD", "true").casefold() != "false":  # 503 until ready
            threading.Thread(target=load, daemon=True, name="index-build").start()
        else:
            load()
        yield

    app = FastAPI(title="Sortivra", version="0.1.0", lifespan=lifespan)
    app.state.services = services
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in settings.frontend_origin.split(",") if o.strip()],
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID"],
    )

    @app.middleware("http")
    async def request_id(request: Request, call_next: Callable):
        request.state.request_id = str(uuid4())
        response = await call_next(request)
        response.headers.setdefault("X-Request-ID", request.state.request_id)
        return response

    @app.get("/", include_in_schema=False)
    def root() -> RedirectResponse:
        return RedirectResponse("/docs")

    app.include_router(create_router())
    app.add_exception_handler(ApiError, api_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_error_handler)
    app.add_exception_handler(Exception, unhandled_error)
    return app
