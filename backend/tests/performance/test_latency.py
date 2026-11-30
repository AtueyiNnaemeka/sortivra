"""G2: p95 end-to-end recommendation latency under 300 ms on sample_dev (PRD phase 5 acceptance)."""

import json
from pathlib import Path
from time import perf_counter

import pytest
from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes
from sortivra.application.scoring import load_weights
from sortivra.domain.models import Filters, Job
from sortivra.evaluation.benchmark_runner import make_profiles, p95

ROOT = Path(__file__).resolve().parents[3]
SAMPLE = ROOT / "data" / "sample" / "sample_dev.jsonl"


@pytest.mark.skipif(not SAMPLE.exists(), reason="sample_dev.jsonl not generated")
def test_p95_under_300ms_on_sample_dev():
    rows = [json.loads(line) for line in SAMPLE.open(encoding="utf-8")]
    jobs = [
        Job(
            job_id=r["job_id"],
            title=r["title"],
            skills=frozenset(r["skills"]),
            location=r["location"],
            category=r["category"],
            employment_type=r["employment_type"],
            salary_min=r["salary_min"],
            experience_min=r["experience_min"],
        )
        for r in rows
    ]
    version, weights = load_weights(ROOT / "backend" / "config" / "scoring_v1.json")
    orchestrator = MatchingOrchestrator(RuntimeIndexes.build(jobs), weights, version)
    samples = []
    for profile in make_profiles(jobs, 42) * 3:
        start = perf_counter()
        orchestrator.recommend(profile, 10, Filters())
        samples.append((perf_counter() - start) * 1000)
    assert p95(samples) < 300
