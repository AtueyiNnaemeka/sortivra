"""Persistence of recommendation runs, candidate profiles, ingestion tasks and benchmark results."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import uuid4

from sortivra.domain.models import CandidateProfile
from sortivra.infrastructure.repositories.database import (
    BenchmarkRunRecord,
    CandidateProfileRecord,
    IngestionTaskRecord,
    MatchFeedbackRecord,
    RecommendationItemRecord,
    RecommendationRunRecord,
)
from sqlalchemy import select
from sqlalchemy.orm import Session


def _now() -> datetime:
    return datetime.now(UTC)


class RunRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def save_run(
        self,
        response: dict[str, object],
        candidate_id: str | None,
        profile_version: int | None,
        k: int,
        filters: dict[str, object],
    ) -> None:
        """Persist a run and its items in O(k) time and space."""
        timings = response["timings_ms"]
        self.session.add(
            RecommendationRunRecord(
                run_id=str(response["run_id"]),
                candidate_id=candidate_id,
                profile_version=profile_version,
                scoring_version=str(response["scoring_version"]),
                index_version=str(response["index_version"]),
                k=k,
                filters=filters,
                pool_size=int(response["pool_size"]),
                stage_timings=timings,  # type: ignore[arg-type]
                latency_ms=float(timings["total"]),  # type: ignore[index]
            )
        )
        self.session.flush()
        for item in response["results"]:  # type: ignore[union-attr]
            breakdown = item["breakdown"]
            self.session.add(
                RecommendationItemRecord(
                    run_id=str(response["run_id"]),
                    rank=item["rank"],
                    job_id=item["job_id"],
                    total_score=item["total_score"],
                    skill_score=breakdown["skill"],
                    semantic_score=breakdown["semantic"],
                    experience_score=breakdown["experience"],
                    role_score=breakdown["role"],
                    location_score=breakdown["location"],
                    matched_skills=item["matched_skills"],
                    missing_skills=item["missing_skills"],
                )
            )
        self.session.commit()

    def run_item(self, run_id: str, job_id: str) -> RecommendationItemRecord | None:
        """Look up one stored item by run and job in O(log n) time with the primary-key index."""
        return self.session.scalar(
            select(RecommendationItemRecord).where(
                RecommendationItemRecord.run_id == run_id, RecommendationItemRecord.job_id == job_id
            )
        )

    def save_feedback(self, item: RecommendationItemRecord, useful: bool) -> None:
        """Insert or replace the vote for one shown result in O(log n) time (primary-key lookup)."""
        vote = self.session.get(MatchFeedbackRecord, (item.run_id, item.job_id))
        if vote is None:
            vote = MatchFeedbackRecord(
                run_id=item.run_id, job_id=item.job_id, rank=item.rank, total_score=item.total_score
            )
            self.session.add(vote)
        vote.useful = useful
        vote.created_at = _now()
        self.session.commit()

    def feedback_summary(self) -> dict[str, object]:
        """Count votes overall and by rank band in O(v) time and O(1) space (v votes)."""
        bands = {"top_3": (1, 3), "rank_4_10": (4, 10), "rank_11_plus": (11, 10**9)}
        totals = {name: [0, 0] for name in bands}  # [votes, useful]
        for rank, useful in self.session.execute(select(MatchFeedbackRecord.rank, MatchFeedbackRecord.useful)):
            for name, (low, high) in bands.items():
                if low <= rank <= high:
                    totals[name][0] += 1
                    totals[name][1] += int(useful)
        votes = sum(v for v, _ in totals.values())
        useful = sum(u for _, u in totals.values())

        def rate(v: int, u: int) -> float | None:
            return round(u / v, 3) if v else None

        return {
            "votes": votes,
            "useful": useful,
            "useful_rate": rate(votes, useful),
            "by_rank": {name: {"votes": v, "useful": u, "useful_rate": rate(v, u)} for name, (v, u) in totals.items()},
        }

    def save_profile(self, candidate_id: str, profile: CandidateProfile, skills: list[str]) -> int:
        """Create or update a consented profile, bumping its version, in O(s) time."""
        row = self.session.get(CandidateProfileRecord, candidate_id)
        if row is None:
            row = CandidateProfileRecord(candidate_id=candidate_id, profile_version=1)
            self.session.add(row)
        else:
            row.profile_version += 1
        row.skills, row.experience_years, row.summary = skills, profile.experience_years, profile.summary
        row.target_roles, row.preferred_locations = list(profile.target_roles), list(profile.preferred_locations)
        row.preferred_work_modes, row.consent_stored = list(profile.preferred_work_modes), True
        self.session.commit()
        return row.profile_version

    def load_profile(self, candidate_id: str) -> CandidateProfile | None:
        """Read a stored profile in O(1) time with the primary-key index."""
        row = self.session.get(CandidateProfileRecord, candidate_id)
        if row is None:
            return None
        return CandidateProfile(
            frozenset(row.skills),
            row.experience_years,
            tuple(row.target_roles),
            tuple(row.preferred_locations),
            tuple(row.preferred_work_modes),
            row.candidate_id,
            row.profile_version,
            row.summary,
        )

    def record_task(self, file_name: str) -> IngestionTaskRecord:
        """Create a queued ingestion task row in O(1) time."""
        task = IngestionTaskRecord(task_id=str(uuid4()), file_name=file_name, status="queued")
        self.session.add(task)
        self.session.commit()
        return task

    def update_task(self, task: IngestionTaskRecord, status: str, **counts: int) -> None:
        """Update status, counts and timestamps in O(1) time."""
        task.status = status
        for name, value in counts.items():
            setattr(task, name, value)
        if status == "running":
            task.started_at = _now()
        else:
            task.finished_at = _now()
        self.session.commit()

    def save_benchmarks(self, run_id: str, rows: list[dict[str, object]]) -> None:
        """Persist benchmark rows in O(rows) time."""
        for row in rows:
            self.session.add(BenchmarkRunRecord(row_id=str(uuid4()), run_id=run_id, **row))  # type: ignore[arg-type]
        self.session.commit()

    def benchmark_rows(self, run_id: str | None) -> tuple[str, list[BenchmarkRunRecord]] | None:
        """Fetch one benchmark batch, or the newest batch when run_id is None."""
        if run_id is None:
            newest = self.session.scalar(select(BenchmarkRunRecord).order_by(BenchmarkRunRecord.created_at.desc()))
            if newest is None:
                return None
            run_id = newest.run_id
        rows = list(
            self.session.scalars(
                select(BenchmarkRunRecord)
                .where(BenchmarkRunRecord.run_id == run_id)
                .order_by(BenchmarkRunRecord.dataset_size)
            )
        )
        return (run_id, rows) if rows else None
