"""Versioned FastAPI routes for the contract in PRD section 10."""

from __future__ import annotations

import hmac
import logging
from dataclasses import dataclass, field
from time import perf_counter
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, File, Header, Query, Request, UploadFile
from sortivra.ai.cv_parser import CvReadError, estimate_years, extract_skills, extract_text
from sortivra.ai.display_labels import DisplayLabels
from sortivra.ai.translator import Translator, TranslatorUnavailable
from sortivra.api.deps import RateLimiter
from sortivra.api.errors import ApiError
from sortivra.api.schemas import FeedbackInput, RecommendationInput, StoredProfileInput, TranslateInput
from sortivra.application.orchestrator import MatchingOrchestrator
from sortivra.domain.levels import is_entry_level
from sortivra.domain.models import CandidateProfile, Filters
from sortivra.domain.skills import SkillNormaliser
from sortivra.infrastructure.repositories.runs import RunRepository

logger = logging.getLogger("sortivra.api")
MAX_CV_BYTES = 5 * 1024 * 1024
MIN_CV_VOCABULARY_DF = 3


@dataclass
class Services:
    """Everything the routes need; ``orchestrator`` stays None until indexes are built."""

    normaliser: SkillNormaliser
    sessions: object
    admin_token: str
    embedding_model: str
    limiter: RateLimiter
    orchestrator: MatchingOrchestrator | None = None
    vocabulary: frozenset[str] = frozenset()
    memory_profiles: dict[str, tuple[CandidateProfile, int]] = field(default_factory=dict)
    running_benchmarks: set[str] = field(default_factory=set)
    translator: Translator | None = None
    labels: DisplayLabels = field(default_factory=DisplayLabels)
    job_sessions: object | None = None  # read-only job catalogue, if it lives apart from runs (see JOBS_DATABASE_URL)


def _ready(request: Request) -> Services:
    services: Services = request.app.state.services
    if services.orchestrator is None:
        raise ApiError(503, "INDEX_NOT_READY", "Search is starting up; please try again in a moment")
    return services


def _throttle(request: Request) -> None:
    request.app.state.services.limiter.check(request)


def create_router() -> APIRouter:
    router = APIRouter(prefix="/api/v1")

    def profile_from(services: Services, source, candidate_id: str | None = None, version: int = 1) -> CandidateProfile:
        return CandidateProfile(
            services.normaliser.normalise_many(source.skills),
            source.experience_years,
            tuple(r.strip() for r in source.target_roles if r.strip()),
            tuple(c.strip() for c in source.preferred_locations if c.strip()),
            tuple(source.preferred_work_modes),
            candidate_id,
            version,
            (source.summary or "").strip() or None,
        )

    def stored_profile(services: Services, candidate_id: str) -> CandidateProfile | None:
        if candidate_id in services.memory_profiles:
            return services.memory_profiles[candidate_id][0]
        with services.sessions() as session:  # type: ignore[operator]
            return RunRepository(session).load_profile(candidate_id)

    @router.get("/health")
    def health(request: Request) -> dict[str, object]:
        services = _ready(request)
        orchestrator = services.orchestrator
        assert orchestrator is not None
        return {
            "status": "ready",
            "jobs_indexed": len(orchestrator.indexes.jobs),
            "index_version": orchestrator.indexes.version,
            "embedding_model": services.embedding_model,
            "semantic_enabled": orchestrator.semantic_enabled,
            "translation_available": services.translator is not None and services.translator.available(),
        }

    @router.get("/skills/suggest")
    def skill_suggest(
        request: Request, q: str = Query(min_length=2), limit: int = Query(8, ge=1, le=8)
    ) -> dict[str, object]:
        orchestrator = _ready(request).orchestrator
        assert orchestrator is not None
        return {
            "items": [
                {"canonical_name": name, "alias_matched": key} for name, key in orchestrator.skill_suggestions(q, limit)
            ]
        }

    @router.get("/titles/suggest")
    def title_suggest(
        request: Request, q: str = Query(min_length=2), limit: int = Query(8, ge=1, le=8)
    ) -> dict[str, object]:
        orchestrator = _ready(request).orchestrator
        assert orchestrator is not None
        return {"items": orchestrator.title_suggestions(q, limit)}

    @router.get("/filters/meta")
    def filters_meta(request: Request) -> dict[str, object]:
        orchestrator = _ready(request).orchestrator
        assert orchestrator is not None
        facets = orchestrator.indexes.facets
        salaries = [job.salary_min for job in orchestrator.indexes.jobs if job.salary_min is not None]
        counted = lambda name: [{"value": value, "count": count} for value, count in facets.counts(name)]  # noqa: E731
        return {
            "categories": counted("category"),
            "locations": counted("location"),
            "employment_types": counted("employment_type"),
            "work_modes": counted("work_mode"),
            "entry_level_jobs": len(facets.match("level", frozenset({"entry"}))),
            "salary_min": min(salaries) if salaries else None,
            "salary_max": max(salaries) if salaries else None,
        }

    @router.post("/cv/parse", dependencies=[Depends(_throttle)])
    async def parse_cv(request: Request, file: UploadFile = File(...)) -> dict[str, object]:
        services = _ready(request)
        content = await file.read(MAX_CV_BYTES + 1)
        if len(content) > MAX_CV_BYTES:
            raise ApiError(413, "FILE_TOO_LARGE", "The CV must be 5 MB or smaller")
        try:
            text = extract_text(file.filename or "", content)
        except CvReadError as error:
            raise ApiError(400, "BAD_REQUEST", str(error)) from error
        return {
            "skills": extract_skills(text, services.normaliser, services.vocabulary),
            "years_estimate": estimate_years(text),
            "text_chars": len(text),
        }

    @router.post("/candidates/profile", dependencies=[Depends(_throttle)])
    def store_profile(request: Request, payload: StoredProfileInput) -> dict[str, object]:
        services = _ready(request)
        candidate_id = payload.candidate_id or str(uuid4())
        profile = profile_from(services, payload, candidate_id)
        with services.sessions() as session:  # type: ignore[operator]
            runs = RunRepository(session)
            known = services.memory_profiles.get(candidate_id)
            if payload.consent_stored:
                version = runs.save_profile(candidate_id, profile, sorted(profile.skills))
                services.memory_profiles.pop(candidate_id, None)
            else:
                version = known[1] + 1 if known else 1
                services.memory_profiles[candidate_id] = (profile, version)
        return {"candidate_id": candidate_id, "profile_version": version}

    @router.post("/recommendations", dependencies=[Depends(_throttle)])
    def recommendations(request: Request, payload: RecommendationInput) -> dict[str, object]:
        services = _ready(request)
        orchestrator = services.orchestrator
        assert orchestrator is not None
        if payload.profile is not None:
            profile = profile_from(services, payload.profile)
        else:
            assert payload.candidate_id is not None
            stored = stored_profile(services, payload.candidate_id)
            if stored is None:
                raise ApiError(404, "NOT_FOUND", "Unknown candidate profile")
            profile = stored
        f = payload.filters
        filters = Filters(
            frozenset(f.category),
            frozenset(f.location),
            frozenset(f.work_mode),
            frozenset(f.employment_type),
            f.salary_min,
            f.salary_max,
            f.entry_level,
        )
        response = orchestrator.recommend(profile, payload.k, filters)
        try:
            with services.sessions() as session:  # type: ignore[operator]
                RunRepository(session).save_run(
                    response, profile.candidate_id, profile.profile_version, payload.k, f.model_dump()
                )
        except Exception:  # a persistence failure must not hide results the user already earned
            logger.exception("could not persist recommendation run %s", response["run_id"])
        results: list[dict] = response["results"]  # type: ignore[assignment]
        learn: list[dict] = response["learn_next"]  # type: ignore[assignment]
        response["labels_en"] = services.labels.for_values(
            (r["title"] for r in results),
            [s for r in results for s in (*r["matched_skills"], *r["missing_skills"])] + [r["skill"] for r in learn],
        )
        return response

    @router.post("/feedback", dependencies=[Depends(_throttle)])
    def feedback(request: Request, payload: FeedbackInput) -> dict[str, object]:
        """Anonymous "was this match useful?" vote on a result that was actually shown in a stored run."""
        services: Services = request.app.state.services
        with services.sessions() as session:  # type: ignore[operator]
            repository = RunRepository(session)
            item = repository.run_item(payload.run_id, payload.job_id)
            if item is None:
                raise ApiError(404, "NOT_FOUND", "That job was not part of this run")
            repository.save_feedback(item, payload.useful)
        return {"run_id": payload.run_id, "job_id": payload.job_id, "useful": payload.useful}

    @router.get("/feedback/summary")
    def feedback_summary(request: Request) -> dict[str, object]:
        """Share of matches users rated useful, overall and by rank band (for the evaluation report)."""
        services: Services = request.app.state.services
        with services.sessions() as session:  # type: ignore[operator]
            return RunRepository(session).feedback_summary()

    @router.get("/jobs/{job_id}")
    def job_detail(request: Request, job_id: str, run_id: str | None = None) -> dict[str, object]:
        services = _ready(request)
        orchestrator = services.orchestrator
        assert orchestrator is not None
        job = orchestrator.indexes.by_id.get(job_id)
        if job is None:
            raise ApiError(404, "NOT_FOUND", "Job not found")
        detail: dict[str, object] = {
            "job_id": job.job_id,
            "title": job.title,
            "company": job.company,
            "location": job.location,
            "description": job.description,
            "requirements": job.requirements,
            "skills": sorted(job.skills),
            "category": job.category,
            "employment_type": job.employment_type,
            "work_mode": job.work_mode,
            "salary": job.salary_text or "Not stated",
            "salary_min": job.salary_min,
            "salary_max": job.salary_max,
            "experience_min": job.experience_min,
            "entry_level": is_entry_level(job),
        }
        if run_id:
            with services.sessions() as session:  # type: ignore[operator]
                item = RunRepository(session).run_item(run_id, job_id)
            if item is not None:
                detail.update(
                    total_score=item.total_score,
                    matched_skills=item.matched_skills,
                    missing_skills=item.missing_skills,
                    breakdown={
                        "skill": item.skill_score,
                        "semantic": item.semantic_score,
                        "experience": item.experience_score,
                        "role": item.role_score,
                        "location": item.location_score,
                    },
                )
        skills = [*job.skills, *(detail.get("matched_skills") or []), *(detail.get("missing_skills") or [])]  # type: ignore[misc]
        detail["labels_en"] = services.labels.for_values([job.title], skills)
        return detail

    @router.post("/translate", dependencies=[Depends(_throttle)])
    def translate(request: Request, payload: TranslateInput) -> dict[str, object]:
        """Translate one stored ad field vi->en. Takes a job_id, never free text, so it is not an open translator."""
        services = _ready(request)
        orchestrator = services.orchestrator
        assert orchestrator is not None
        job = orchestrator.indexes.by_id.get(payload.job_id)
        if job is None:
            raise ApiError(404, "NOT_FOUND", "Job not found")
        translator = services.translator
        if translator is None:
            raise ApiError(503, "TRANSLATION_UNAVAILABLE", "Translation is not available")
        source = (job.description if payload.field == "description" else job.requirements) or ""
        started = perf_counter()
        try:
            key = (job.job_id, payload.field)
            text, cached = translator.translate_cached(key, source) if source.strip() else ("", True)
        except TranslatorUnavailable as exc:
            logger.warning("translation unavailable: %s", exc)
            raise ApiError(503, "TRANSLATION_UNAVAILABLE", "Translation is not available") from exc
        return {
            "job_id": job.job_id,
            "field": payload.field,
            "source_lang": "vi",
            "target_lang": "en",
            "text": text,
            "cached": cached,
            "model": "opus-mt-vi-en",
            "elapsed_ms": round((perf_counter() - started) * 1000, 1),
        }

    @router.post("/benchmarks", dependencies=[Depends(_throttle)])
    def start_benchmark(
        request: Request, background: BackgroundTasks, x_admin_token: str | None = Header(default=None)
    ) -> dict[str, object]:
        services = _ready(request)
        if not services.admin_token or not hmac.compare_digest(x_admin_token or "", services.admin_token):
            raise ApiError(404, "NOT_FOUND", "Resource not found")  # hide the endpoint from non-admins
        orchestrator = services.orchestrator
        assert orchestrator is not None
        run_id = str(uuid4())
        services.running_benchmarks.add(run_id)

        def work() -> None:
            from sortivra.evaluation.benchmark_runner import default_sizes, run_suite

            try:
                jobs = orchestrator.indexes.jobs
                rows = run_suite(jobs, default_sizes(len(jobs)), repetitions=5, seed=42)
                with services.sessions() as session:  # type: ignore[operator]
                    RunRepository(session).save_benchmarks(run_id, rows)
            except Exception:
                logger.exception("benchmark %s failed", run_id)
            finally:
                services.running_benchmarks.discard(run_id)

        background.add_task(work)
        return {"run_id": run_id, "status": "queued"}

    @router.get("/benchmarks/{run_id}")
    @router.get("/benchmarks/latest")  # registered first so "latest" is not captured by {run_id}
    def benchmark(request: Request, run_id: str | None = None) -> dict[str, object]:
        services = _ready(request)
        if run_id in services.running_benchmarks:
            return {"run_id": run_id, "status": "running", "results": []}
        with services.sessions() as session:  # type: ignore[operator]
            found = RunRepository(session).benchmark_rows(run_id)
        if found is None and run_id is None and services.running_benchmarks:
            return {"run_id": next(iter(services.running_benchmarks)), "status": "running", "results": []}
        if found is None:
            raise ApiError(404, "NOT_FOUND", "No benchmark results yet")
        found_id, rows = found
        return {
            "run_id": found_id,
            "status": "done",
            "created_at": rows[0].created_at.isoformat(),
            "environment": rows[0].environment,
            "seed": rows[0].seed,
            "results": [
                {
                    "algorithm": r.algorithm,
                    "dataset_size": r.dataset_size,
                    "repetitions": r.repetitions,
                    "median_ms": r.median_ms,
                    "p95_ms": r.p95_ms,
                    "comparisons": r.comparisons,
                    "records_examined": r.records_examined,
                    "correctness_passed": r.correctness_passed,
                    "note": r.note,
                }
                for r in rows
            ],
        }

    return router
