"""Repository layer: all SQL lives here, never in the online matching engine."""

from __future__ import annotations

from datetime import date

import numpy as np
from sortivra.domain.models import Job
from sortivra.infrastructure.ingestion.dedupe import content_fingerprint
from sortivra.infrastructure.repositories.database import JobEmbeddingRecord, JobRecord, SkillRecord
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

_COPIED_FIELDS = (
    "company",
    "location",
    "work_mode",
    "category",
    "employment_type",
    "salary_text",
    "salary_min",
    "salary_max",
    "experience_min",
    "experience_max",
    "description",
    "requirements",
    "dataset_version",
)


class JobRepository:
    def __init__(self, session: Session) -> None:
        self.session = session
        self._skills: dict[str, SkillRecord] | None = None

    def _skill_cache(self) -> dict[str, SkillRecord]:
        if self._skills is None:
            self._skills = {row.canonical_name: row for row in self.session.scalars(select(SkillRecord))}
        return self._skills

    def known_fingerprints(self) -> set[str]:
        """Load stored content hashes in O(n) time and O(n) space to seed the F11 hash set."""
        return set(self.session.scalars(select(JobRecord.content_hash)))

    def upsert(self, record: dict[str, object]) -> bool:
        """Persist a canonical job and its skills in O(s) time; False when content is a duplicate."""
        content_hash = content_fingerprint(str(record["title"]), record.get("company"), record.get("description"))  # type: ignore[arg-type]
        job = self.session.get(JobRecord, record["job_id"])
        if job is None:
            if self.session.scalar(select(JobRecord.job_id).where(JobRecord.content_hash == content_hash)):
                return False
            job = JobRecord(
                job_id=str(record["job_id"]),
                source_id=str(record.get("source_id") or record["job_id"]),
                title=str(record["title"]),
                content_hash=content_hash,
                dataset_version=str(record["dataset_version"]),
            )
            self.session.add(job)
        for field in _COPIED_FIELDS:
            setattr(job, field, record.get(field))
        posted = record.get("posted_date")
        job.posted_date = date.fromisoformat(str(posted)) if posted else None
        cache = self._skill_cache()
        skills: list[SkillRecord] = []
        for name in record.get("skills", []):  # type: ignore[union-attr]
            skill = cache.get(name)
            if skill is None:
                skill = cache[name] = SkillRecord(canonical_name=name, aliases=[])
                self.session.add(skill)
            skills.append(skill)
        job.skills = skills
        return True

    def load_jobs(self) -> list[Job]:
        """Load canonical jobs ordered by job_id in O(n log n + s) time and O(n + s) space."""
        rows = self.session.scalars(
            select(JobRecord).options(selectinload(JobRecord.skills)).order_by(JobRecord.job_id)
        )
        return [
            Job(
                job_id=row.job_id,
                source_id=row.source_id,
                title=row.title,
                company=row.company,
                location=row.location,
                salary_text=row.salary_text,
                salary_min=row.salary_min,
                salary_max=row.salary_max,
                description=row.description,
                requirements=row.requirements,
                skills=frozenset(skill.canonical_name for skill in row.skills),
                category=row.category,
                employment_type=row.employment_type,
                work_mode=row.work_mode,  # type: ignore[arg-type]
                experience_min=row.experience_min,
                experience_max=row.experience_max,
                posted_date=row.posted_date,
            )
            for row in rows
        ]

    def save_embeddings(
        self, vectors: dict[str, tuple[float, ...]], model_name: str, model_version: str, fingerprints: dict[str, str]
    ) -> None:
        """Upsert float32 vectors in O(n*d) time and space."""
        for job_id, vector in vectors.items():
            row = self.session.get(JobEmbeddingRecord, job_id)
            if row is None:
                row = JobEmbeddingRecord(
                    job_id=job_id, model_name=model_name, model_version=model_version, vector=b"", text_fingerprint=""
                )
                self.session.add(row)
            row.vector = np.asarray(vector, dtype="<f4").tobytes()
            row.model_name, row.model_version, row.text_fingerprint = model_name, model_version, fingerprints[job_id]

    def embedded_fingerprints(self, model_name: str) -> dict[str, str]:
        """Return job_id to text fingerprint for already-embedded jobs in O(n) time and space."""
        query = select(JobEmbeddingRecord.job_id, JobEmbeddingRecord.text_fingerprint).where(
            JobEmbeddingRecord.model_name == model_name
        )
        return {job_id: fingerprint for job_id, fingerprint in self.session.execute(query)}

    def load_embedding_matrix(self, job_ids: list[str], model_name: str) -> np.ndarray | None:
        """Return an (n, d) float32 matrix aligned to job_ids, or None unless every job is embedded."""
        stored = {
            job_id: vector
            for job_id, vector in self.session.execute(
                select(JobEmbeddingRecord.job_id, JobEmbeddingRecord.vector).where(
                    JobEmbeddingRecord.model_name == model_name
                )
            )
        }
        if not job_ids or any(job_id not in stored for job_id in job_ids):
            return None
        return np.stack([np.frombuffer(stored[job_id], dtype="<f4") for job_id in job_ids])
