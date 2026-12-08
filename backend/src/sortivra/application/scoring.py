"""Deterministic v1 scoring from PRD section 9."""

import json
import re
from dataclasses import dataclass
from pathlib import Path

from sortivra.domain.locations import canonical_city, city_set
from sortivra.domain.models import CandidateProfile, Job

TOKEN_PATTERN = re.compile(r"[\w+#.]+", re.UNICODE)


@dataclass(frozen=True)
class ScoreComponents:
    skill: float
    semantic: float
    experience: float
    role: float
    location: float
    total: float
    skills_missing: bool


@dataclass(frozen=True)
class ProfileFeatures:
    """Per-request values derived once from the profile so per-job scoring stays cheap."""

    role_tokens: tuple[frozenset[str], ...]
    cities: tuple[str, ...]
    work_modes: frozenset[str]
    years: float | None


def load_weights(path: Path) -> tuple[str, dict[str, float]]:
    """Load frozen scoring weights in O(1) time and O(1) space for this fixed config."""
    config = json.loads(path.read_text())
    return config["version"], config["weights"]


def tokens(text: str) -> frozenset[str]:
    """Tokenise text into a hash set in O(n) time and space."""
    return frozenset(TOKEN_PATTERN.findall(text.casefold()))


def features_for(profile: CandidateProfile) -> ProfileFeatures:
    """Precompute profile features in O(profile size) time and space."""
    return ProfileFeatures(
        tuple(tokens(role) for role in profile.target_roles),
        tuple(canonical_city(city) or city.casefold().strip() for city in profile.preferred_locations if city.strip()),
        frozenset(profile.preferred_work_modes),
        profile.experience_years,
    )


def effective_weights(weights: dict[str, float], skills_missing: bool, semantic_enabled: bool) -> dict[str, float]:
    """Apply the PRD missing-data weight moves in O(1) time and space."""
    active = dict(weights)
    if skills_missing:
        active["semantic"] += active["skill"]
        active["skill"] = 0.0
    if not semantic_enabled:
        active["skill"] += active["semantic"]
        active["semantic"] = 0.0
    return active


def score(
    features: ProfileFeatures,
    job: Job,
    overlap: int,
    title_tokens: frozenset[str],
    semantic: float | None,
    weights: dict[str, float],
) -> ScoreComponents:
    """Score one job in O(roles + cities) time and O(1) space; ``overlap`` is |candidate ∩ job skills| from F4."""
    skills_missing = not job.skills
    skill_value = overlap / len(job.skills) if job.skills else 0.0
    semantic_value = max(0.0, min(1.0, semantic)) if semantic is not None else 0.0
    if job.experience_min is None or features.years is None:
        experience = 0.5
    elif job.experience_min == 0:
        experience = 1.0
    else:
        experience = min(1.0, features.years / job.experience_min)
    role = 0.5
    if features.role_tokens:
        role = max(
            (len(r & title_tokens) / len(r | title_tokens) if r | title_tokens else 0.0) for r in features.role_tokens
        )
    parts: list[float] = []
    if features.cities:
        # canonical cities on both sides: "TP.HCM" matches "hồ chí minh", and a Hà Đông job matches Hà Nội
        job_cities = city_set(job.location)
        if not job.location:
            parts.append(0.5)
        elif job_cities:
            parts.append(float(any(city in job_cities for city in features.cities)))
        else:  # a location we cannot parse into a city: fall back to plain text containment
            location_cf = job.location.casefold()
            parts.append(float(any(city in location_cf for city in features.cities)))
    if features.work_modes:
        parts.append(0.5 if not job.work_mode else float(job.work_mode in features.work_modes))
    location = sum(parts) / len(parts) if parts else 0.5
    active = effective_weights(weights, skills_missing, semantic is not None)
    total = (
        active["skill"] * skill_value
        + active["semantic"] * semantic_value
        + active["experience"] * experience
        + active["role"] * role
        + active["location"] * location
    )
    return ScoreComponents(
        skill_value, semantic_value, experience, role, location, max(0.0, min(1.0, total)), skills_missing
    )
