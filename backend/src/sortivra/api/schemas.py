"""Pydantic API contracts for /api/v1."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator


class ProfileInput(BaseModel):
    skills: list[str] = Field(default_factory=list, max_length=60)
    experience_years: float | None = Field(default=None, ge=0, le=60)
    target_roles: list[str] = Field(default_factory=list, max_length=20)
    preferred_locations: list[str] = Field(default_factory=list, max_length=20)
    preferred_work_modes: list[Literal["onsite", "hybrid", "remote"]] = Field(default_factory=list)
    summary: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def has_skills_or_roles(self) -> "ProfileInput":
        if not any(s.strip() for s in self.skills) and not any(r.strip() for r in self.target_roles):
            raise ValueError("provide at least one skill or target role")
        return self


class FilterInput(BaseModel):
    category: list[str] = Field(default_factory=list)
    location: list[str] = Field(default_factory=list)
    work_mode: list[str] = Field(default_factory=list)
    employment_type: list[str] = Field(default_factory=list)
    salary_min: float | None = Field(default=None, ge=0)
    salary_max: float | None = Field(default=None, ge=0)
    entry_level: bool = False

    @model_validator(mode="after")
    def ordered_range(self) -> "FilterInput":
        if self.salary_min is not None and self.salary_max is not None and self.salary_min > self.salary_max:
            raise ValueError("salary_min must not exceed salary_max")
        return self


class RecommendationInput(BaseModel):
    profile: ProfileInput | None = None
    candidate_id: str | None = None
    k: int = Field(default=10, ge=1, le=50)
    filters: FilterInput = Field(default_factory=FilterInput)

    @model_validator(mode="after")
    def one_source(self) -> "RecommendationInput":
        if (self.profile is None) == (self.candidate_id is None):
            raise ValueError("provide exactly one of profile or candidate_id")
        return self


class StoredProfileInput(ProfileInput):
    consent_stored: bool = False
    candidate_id: str | None = None


class TranslateInput(BaseModel):
    job_id: str = Field(min_length=1, max_length=64)
    field: Literal["description", "requirements"]


class FeedbackInput(BaseModel):
    run_id: str = Field(min_length=1, max_length=64)
    job_id: str = Field(min_length=1, max_length=64)
    useful: bool
