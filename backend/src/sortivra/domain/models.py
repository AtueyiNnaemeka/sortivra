"""Typed domain records shared by the matching and ingestion paths."""

from dataclasses import dataclass, field
from datetime import date
from typing import Literal


@dataclass(frozen=True)
class Job:
    job_id: str
    title: str
    skills: frozenset[str]
    source_id: str = ""
    company: str | None = None
    location: str | None = None
    salary_text: str | None = None
    salary_min: float | None = None
    salary_max: float | None = None
    description: str | None = None
    requirements: str | None = None
    category: str | None = None
    employment_type: str | None = None
    work_mode: Literal["onsite", "hybrid", "remote"] | None = None
    experience_min: float | None = None
    experience_max: float | None = None
    posted_date: date | None = None
    embedding: tuple[float, ...] | None = None


@dataclass(frozen=True)
class CandidateProfile:
    skills: frozenset[str]
    experience_years: float | None = None
    target_roles: tuple[str, ...] = ()
    preferred_locations: tuple[str, ...] = ()
    preferred_work_modes: tuple[str, ...] = ()
    candidate_id: str | None = None
    profile_version: int = 1
    summary: str | None = None


@dataclass(frozen=True)
class Filters:
    category: frozenset[str] = field(default_factory=frozenset)
    location: frozenset[str] = field(default_factory=frozenset)
    work_mode: frozenset[str] = field(default_factory=frozenset)
    employment_type: frozenset[str] = field(default_factory=frozenset)
    salary_min: float | None = None
    salary_max: float | None = None
    entry_level: bool = False
