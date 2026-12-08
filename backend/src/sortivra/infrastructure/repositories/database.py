"""SQLAlchemy database schema and session factory for Sortivra persistence."""

from __future__ import annotations

from datetime import UTC, date, datetime
from os import getenv
from pathlib import Path

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Table,
    Text,
    create_engine,
    inspect,
    text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker


def _now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    """Base class for all relational persistence models."""


job_skills = Table(
    "job_skills",
    Base.metadata,
    Column("job_id", String, ForeignKey("jobs.job_id", ondelete="CASCADE"), primary_key=True),
    Column("skill_id", Integer, ForeignKey("skills.skill_id"), primary_key=True),
)


class JobRecord(Base):
    __tablename__ = "jobs"
    job_id: Mapped[str] = mapped_column(String, primary_key=True)
    source_id: Mapped[str] = mapped_column(String, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    company: Mapped[str | None] = mapped_column(Text)
    location: Mapped[str | None] = mapped_column(Text)
    work_mode: Mapped[str | None] = mapped_column(String)
    category: Mapped[str | None] = mapped_column(Text)
    employment_type: Mapped[str | None] = mapped_column(Text)
    salary_text: Mapped[str | None] = mapped_column(Text)
    salary_min: Mapped[float | None] = mapped_column(Float)
    salary_max: Mapped[float | None] = mapped_column(Float)
    experience_min: Mapped[float | None] = mapped_column(Float)
    experience_max: Mapped[float | None] = mapped_column(Float)
    description: Mapped[str | None] = mapped_column(Text)
    requirements: Mapped[str | None] = mapped_column(Text)
    posted_date: Mapped[date | None] = mapped_column(Date)
    source_name: Mapped[str] = mapped_column(String, default="vietjobs")
    content_hash: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    dataset_version: Mapped[str] = mapped_column(String, nullable=False)
    ingested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    skills: Mapped[list[SkillRecord]] = relationship(secondary=job_skills, lazy="selectin")


class SkillRecord(Base):
    __tablename__ = "skills"
    skill_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    canonical_name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list)
    category: Mapped[str | None] = mapped_column(String)


class RecommendationRunRecord(Base):
    __tablename__ = "recommendation_runs"
    run_id: Mapped[str] = mapped_column(String, primary_key=True)
    candidate_id: Mapped[str | None] = mapped_column(String)
    profile_version: Mapped[int | None] = mapped_column(Integer)
    scoring_version: Mapped[str] = mapped_column(String, nullable=False)
    index_version: Mapped[str] = mapped_column(String, nullable=False)
    k: Mapped[int] = mapped_column(Integer, nullable=False)
    filters: Mapped[dict[str, object]] = mapped_column(JSON, default=dict)
    pool_size: Mapped[int] = mapped_column(Integer, nullable=False)
    stage_timings: Mapped[dict[str, float]] = mapped_column(JSON, default=dict)
    latency_ms: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class JobEmbeddingRecord(Base):
    """One float32 vector per job, stored as raw little-endian bytes (see docs/decisions.md)."""

    __tablename__ = "job_embeddings"
    job_id: Mapped[str] = mapped_column(String, ForeignKey("jobs.job_id", ondelete="CASCADE"), primary_key=True)
    model_name: Mapped[str] = mapped_column(String, nullable=False)
    model_version: Mapped[str] = mapped_column(String, nullable=False)
    vector: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    text_fingerprint: Mapped[str] = mapped_column(String, nullable=False)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class CandidateProfileRecord(Base):
    __tablename__ = "candidate_profiles"
    candidate_id: Mapped[str] = mapped_column(String, primary_key=True)
    skills: Mapped[list[str]] = mapped_column(JSON, default=list)
    experience_years: Mapped[float | None] = mapped_column(Float)
    target_roles: Mapped[list[str]] = mapped_column(JSON, default=list)
    preferred_locations: Mapped[list[str]] = mapped_column(JSON, default=list)
    preferred_work_modes: Mapped[list[str]] = mapped_column(JSON, default=list)
    summary: Mapped[str | None] = mapped_column(Text)
    profile_version: Mapped[int] = mapped_column(Integer, default=1)
    consent_stored: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class RecommendationItemRecord(Base):
    __tablename__ = "recommendation_items"
    run_id: Mapped[str] = mapped_column(String, ForeignKey("recommendation_runs.run_id"), primary_key=True)
    rank: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[str] = mapped_column(String, ForeignKey("jobs.job_id"), nullable=False)
    total_score: Mapped[float] = mapped_column(Float, nullable=False)
    skill_score: Mapped[float] = mapped_column(Float, nullable=False)
    semantic_score: Mapped[float] = mapped_column(Float, nullable=False)
    experience_score: Mapped[float] = mapped_column(Float, nullable=False)
    role_score: Mapped[float] = mapped_column(Float, nullable=False)
    location_score: Mapped[float] = mapped_column(Float, nullable=False)
    matched_skills: Mapped[list[str]] = mapped_column(JSON, default=list)
    missing_skills: Mapped[list[str]] = mapped_column(JSON, default=list)


class MatchFeedbackRecord(Base):
    """One anonymous "was this match useful?" vote per shown result; voting again replaces it."""

    __tablename__ = "match_feedback"
    run_id: Mapped[str] = mapped_column(String, ForeignKey("recommendation_runs.run_id"), primary_key=True)
    job_id: Mapped[str] = mapped_column(String, primary_key=True)
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    total_score: Mapped[float] = mapped_column(Float, nullable=False)
    useful: Mapped[bool] = mapped_column(Boolean, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class IngestionTaskRecord(Base):
    __tablename__ = "ingestion_tasks"
    task_id: Mapped[str] = mapped_column(String, primary_key=True)
    file_name: Mapped[str] = mapped_column(String, nullable=False)
    status: Mapped[str] = mapped_column(String, nullable=False, default="queued")
    rows_read: Mapped[int] = mapped_column(Integer, default=0)
    rows_loaded: Mapped[int] = mapped_column(Integer, default=0)
    rows_rejected: Mapped[int] = mapped_column(Integer, default=0)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class BenchmarkRunRecord(Base):
    __tablename__ = "benchmark_runs"
    row_id: Mapped[str] = mapped_column(String, primary_key=True)
    run_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    algorithm: Mapped[str] = mapped_column(String, nullable=False)
    dataset_size: Mapped[int] = mapped_column(Integer, nullable=False)
    repetitions: Mapped[int] = mapped_column(Integer, nullable=False)
    median_ms: Mapped[float | None] = mapped_column(Float)
    p95_ms: Mapped[float | None] = mapped_column(Float)
    comparisons: Mapped[int | None] = mapped_column(Integer)
    records_examined: Mapped[int | None] = mapped_column(Integer)
    environment: Mapped[dict[str, object]] = mapped_column(JSON, default=dict)
    seed: Mapped[int] = mapped_column(Integer, nullable=False)
    correctness_passed: Mapped[bool | None] = mapped_column(Boolean)
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


ROOT = Path(__file__).resolve().parents[5]


def default_database_url() -> str:
    """Return DATABASE_URL, or a SQLite file in the project root, in O(1) time and space."""
    return getenv("DATABASE_URL") or f"sqlite:///{ROOT / 'sortivra.db'}"


def session_factory(database_url: str | None = None):
    """Return a session factory in O(1) time and O(1) space."""
    url = database_url or default_database_url()
    kwargs = {"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {}
    engine = create_engine(url, future=True, **kwargs)
    return sessionmaker(engine, expire_on_commit=False), engine


def prepare_schema(engine) -> None:
    """Create missing tables and add missing nullable columns to older databases (no data is touched)."""
    Base.metadata.create_all(engine)
    existing = inspect(engine)
    with engine.begin() as connection:
        for table in Base.metadata.sorted_tables:
            present = {column["name"] for column in existing.get_columns(table.name)}
            for column in table.columns:
                if column.name not in present and column.nullable:
                    ddl = column.type.compile(dialect=engine.dialect)
                    connection.execute(text(f'ALTER TABLE {table.name} ADD COLUMN "{column.name}" {ddl}'))
