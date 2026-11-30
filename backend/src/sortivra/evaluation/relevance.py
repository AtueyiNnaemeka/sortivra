"""Relevance-set construction and weight-sensitivity analysis (PRD 13.3, 13.4, phase 9)."""

from __future__ import annotations

import random

from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes
from sortivra.domain.models import CandidateProfile, Filters, Job

SENSITIVITY_STEP = 0.05


def build_profiles(jobs: list[Job], count: int = 20, seed: int = 42) -> list[tuple[str, CandidateProfile, str]]:
    """Pick one seeded job per category (cycling) and derive a profile from its skills.

    Returns (profile_id, profile, source_job_id). The source job is only a seed for realistic skills;
    it is not a relevance label.
    """
    rng = random.Random(seed)
    by_category: dict[str, list[Job]] = {}
    for job in jobs:
        if len(job.skills) >= 4 and job.category:
            by_category.setdefault(job.category, []).append(job)
    categories = sorted(by_category)
    profiles = []
    for index in range(count):
        job = rng.choice(by_category[categories[index % len(categories)]])
        skills = rng.sample(sorted(job.skills), min(len(job.skills), rng.randint(3, 5)))
        profiles.append(
            (
                f"P{index + 1:02d}",
                CandidateProfile(frozenset(skills), float(rng.randint(0, 5)), (job.title,), ("hà nội",)),
                job.job_id,
            )
        )
    return profiles


def pooled_candidates(orchestrator: MatchingOrchestrator, profile: CandidateProfile, depth: int = 15) -> list[str]:
    """Return the top ``depth`` job IDs for labelling in O(retrieval + scoring) time."""
    results = orchestrator.recommend(profile, depth, Filters())["results"]
    return [item["job_id"] for item in results]  # type: ignore[index, union-attr]


def perturbed_weights(weights: dict[str, float], name: str, delta: float) -> dict[str, float]:
    """Shift one weight by delta and renormalise so the weights still sum to 1."""
    changed = dict(weights)
    changed[name] = max(0.0, changed[name] + delta)
    total = sum(changed.values())
    return {key: value / total for key, value in changed.items()}


def sensitivity(
    indexes: RuntimeIndexes, weights: dict[str, float], profiles: list[CandidateProfile], k: int = 10
) -> dict[str, float]:
    """Mean Top-K overlap (|A ∩ B| / K) between default and perturbed weights, per perturbed component."""
    baseline = MatchingOrchestrator(indexes, weights, "base")
    reference = [[r["job_id"] for r in baseline.recommend(p, k, Filters())["results"]] for p in profiles]  # type: ignore[index, union-attr]
    report: dict[str, float] = {}
    for name in weights:
        overlaps = []
        for delta in (-SENSITIVITY_STEP, SENSITIVITY_STEP):
            shifted = MatchingOrchestrator(indexes, perturbed_weights(weights, name, delta), "shifted")
            for expected, profile in zip(reference, profiles, strict=True):
                got = [r["job_id"] for r in shifted.recommend(profile, k, Filters())["results"]]  # type: ignore[index, union-attr]
                overlaps.append(len(set(expected) & set(got)) / k if expected else 1.0)
        report[name] = sum(overlaps) / len(overlaps)
    return report
