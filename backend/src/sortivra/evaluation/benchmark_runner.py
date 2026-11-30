"""Benchmark harness: baselines and the optimised path on identical inputs (PRD 6.1, 13.2)."""

from __future__ import annotations

import json
import math
import platform
import random
import statistics
import sys
from collections.abc import Callable
from pathlib import Path
from time import perf_counter

import numpy as np

from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes
from sortivra.application.scoring import ScoreComponents, features_for, score
from sortivra.domain.models import CandidateProfile, Filters, Job
from sortivra.dsa.binary_search import SearchStats, lower_bound
from sortivra.dsa.top_k_heap import TopKHeap
from sortivra.evaluation.baselines.linear_search import ScanStats, linear_scan_overlaps
from sortivra.evaluation.baselines.recursive_binary_search import recursive_lower_bound
from sortivra.evaluation.baselines.sorting import QUADRATIC, SORTS, SortStats

SNAPSHOT_SIZES = (100, 500, 1_000, 5_000, 10_000, 25_000)
QUERIES = 20
K = 10
QUADRATIC_CAP = 2_000
ROOT = Path(__file__).resolve().parents[4]
WEIGHTS = json.loads((ROOT / "backend" / "config" / "scoring_v1.json").read_text())["weights"]


def default_sizes(total: int) -> list[int]:
    """Snapshot sizes that fit the data, plus the full set, in O(1) time."""
    return sorted({size for size in SNAPSHOT_SIZES if size < total} | {total})


def environment() -> dict[str, object]:
    """Capture hardware and software versions in O(1) time."""
    return {
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "machine": platform.machine(),
        "processor": platform.processor(),
        "numpy": np.__version__,
    }


def p95(samples: list[float]) -> float:
    """Nearest-rank 95th percentile in O(n log n) time."""
    ordered = sorted(samples)
    return ordered[max(0, math.ceil(0.95 * len(ordered)) - 1)]


def make_profiles(jobs: list[Job], seed: int, count: int = QUERIES) -> list[CandidateProfile]:
    """Build reproducible profiles from the skills of seeded random jobs, in O(count) time."""
    rng = random.Random(seed)
    skilled = [job for job in jobs if len(job.skills) >= 3]
    profiles = []
    for _ in range(count):
        job = rng.choice(skilled)
        skills = rng.sample(sorted(job.skills), min(len(job.skills), rng.randint(3, 6)))
        profiles.append(CandidateProfile(frozenset(skills), float(rng.randint(0, 6)), (job.title,), ("hà nội",), ()))
    return profiles


def measure(action: Callable[[], object], repetitions: int) -> list[float]:
    """Run one warm-up then time ``repetitions`` calls, returning milliseconds."""
    action()
    samples = []
    for _ in range(repetitions):
        start = perf_counter()
        action()
        samples.append((perf_counter() - start) * 1000)
    return samples


def _row(
    algorithm: str,
    size: int,
    repetitions: int,
    samples: list[float] | None,
    seed: int,
    env: dict[str, object],
    *,
    comparisons: int | None = None,
    examined: int | None = None,
    correct: bool | None = None,
    note: str | None = None,
) -> dict[str, object]:
    return {
        "algorithm": algorithm,
        "dataset_size": size,
        "repetitions": repetitions,
        "median_ms": round(statistics.median(samples), 4) if samples else None,
        "p95_ms": round(p95(samples), 4) if samples else None,
        "comparisons": comparisons,
        "records_examined": examined,
        "environment": env,
        "seed": seed,
        "correctness_passed": correct,
        "note": note,
    }


def _scored(indexes: RuntimeIndexes, profile: CandidateProfile) -> list[tuple[tuple[float, ...], object]]:
    features = features_for(profile)
    overlaps = indexes.inverted.retrieve(profile.skills)
    items = []
    for ordinal, overlap in overlaps.items():
        job = indexes.jobs[ordinal]
        parts: ScoreComponents = score(features, job, overlap, indexes.title_tokens[ordinal], None, WEIGHTS)
        items.append(((parts.total, -ordinal), ordinal))
    return items


def _heap_topk(items: list[tuple[tuple[float, ...], object]], k: int) -> tuple[list[object], int]:
    heap: TopKHeap[object] = TopKHeap(k)
    for key, value in items:
        heap.offer(key, value)
    return heap.extract_descending(), heap.comparisons


def _bench_retrieval(
    indexes: RuntimeIndexes, profiles: list[CandidateProfile], size: int, reps: int, seed: int, env: dict
) -> list[dict]:
    jobs = indexes.jobs
    scan = ScanStats()
    scanned = [linear_scan_overlaps(jobs, p.skills, scan) for p in profiles]
    indexed = [indexes.inverted.retrieve(p.skills) for p in profiles]
    correct = scanned == indexed
    touched = sum(indexes.inverted.postings_size(skill) for p in profiles for skill in p.skills)
    linear_samples, index_samples = [], []
    for profile in profiles:
        linear_samples += measure(lambda p=profile: linear_scan_overlaps(jobs, p.skills, ScanStats()), reps)
        index_samples += measure(lambda p=profile: indexes.inverted.retrieve(p.skills), reps)
    return [
        _row(
            "linear_scan",
            size,
            reps,
            linear_samples,
            seed,
            env,
            comparisons=scan.comparisons // len(profiles),
            examined=scan.records_examined // len(profiles),
            correct=correct,
            note="per query",
        ),
        _row(
            "inverted_index",
            size,
            reps,
            index_samples,
            seed,
            env,
            comparisons=touched // len(profiles),
            examined=touched // len(profiles),
            correct=correct,
            note="per query; comparisons = posting entries read",
        ),
    ]


def _bench_topk(
    indexes: RuntimeIndexes, profiles: list[CandidateProfile], size: int, reps: int, seed: int, env: dict, cap: int
) -> list[dict]:
    items = max((_scored(indexes, p) for p in profiles), key=len)
    if not items:
        return []
    expected, heap_comparisons = _heap_topk(items, K)
    heap_samples = measure(lambda: _heap_topk(items, K), reps)
    rows = [
        _row(
            "heap_top_k",
            size,
            reps,
            heap_samples,
            seed,
            env,
            comparisons=heap_comparisons,
            examined=len(items),
            correct=True,
            note=f"M={len(items)} scored jobs, K={K}",
        )
    ]
    for name, sorter in SORTS.items():
        if name in QUADRATIC and len(items) > cap:
            rows.append(
                _row(
                    name,
                    size,
                    0,
                    None,
                    seed,
                    env,
                    examined=len(items),
                    note=f"skipped: M={len(items)} exceeds quadratic cap {cap}",
                )
            )
            continue
        stats = SortStats()
        ordered = sorter(items, stats)
        top = [value for _, value in ordered[::-1][:K]]
        rows.append(
            _row(
                name,
                size,
                reps,
                measure(lambda s=sorter: s(items, SortStats()), reps),
                seed,
                env,
                comparisons=stats.comparisons,
                examined=len(items),
                correct=top == expected,
                note=f"M={len(items)} full sort then slice",
            )
        )
    return rows


def _bench_search(indexes: RuntimeIndexes, size: int, reps: int, seed: int, env: dict) -> list[dict]:
    rng = random.Random(seed)
    keys = indexes.title_keys
    prefixes = [rng.choice(keys)[: rng.randint(2, 6)] for _ in range(200)]
    iterative, recursive = SearchStats(), SearchStats()
    correct = all(lower_bound(keys, p, iterative) == recursive_lower_bound(keys, p, recursive) for p in prefixes)

    def run(function: Callable) -> Callable[[], None]:
        def action() -> None:
            for prefix in prefixes:
                function(keys, prefix)

        return action

    # samples are per batch of 200 lookups
    return [
        _row(
            "binary_search_iterative",
            size,
            reps,
            measure(run(lower_bound), reps),
            seed,
            env,
            comparisons=iterative.comparisons // len(prefixes),
            examined=len(keys),
            correct=correct,
            note="per 200 lookups; comparisons per lookup",
        ),
        _row(
            "binary_search_recursive",
            size,
            reps,
            measure(run(recursive_lower_bound), reps),
            seed,
            env,
            comparisons=recursive.comparisons // len(prefixes),
            examined=len(keys),
            correct=correct,
            note="per 200 lookups; O(log n) stack",
        ),
    ]


def _baseline_pipeline(indexes: RuntimeIndexes, profile: CandidateProfile) -> list[str]:
    """Linear scan + full merge sort with the identical scoring rules."""
    overlaps = linear_scan_overlaps(indexes.jobs, profile.skills, ScanStats())
    features = features_for(profile)
    items = [
        ((score(features, indexes.jobs[o], c, indexes.title_tokens[o], None, WEIGHTS).total, -o), o)
        for o, c in overlaps.items()
    ]
    ordered = SORTS["merge_sort"](items, SortStats())
    return [indexes.jobs[ordinal].job_id for _, ordinal in ordered[::-1][:K]]  # type: ignore[index]


def _bench_pipeline(
    indexes: RuntimeIndexes, profiles: list[CandidateProfile], size: int, reps: int, seed: int, env: dict
) -> list[dict]:
    orchestrator = MatchingOrchestrator(indexes, WEIGHTS, "benchmark")
    optimised = [[r["job_id"] for r in orchestrator.recommend(p, K, Filters())["results"]] for p in profiles]  # type: ignore[index, union-attr]
    baseline = [_baseline_pipeline(indexes, p) for p in profiles]
    correct = optimised == baseline
    fast, slow = [], []
    for profile in profiles:
        fast += measure(lambda p=profile: orchestrator.recommend(p, K, Filters()), reps)
        slow += measure(lambda p=profile: _baseline_pipeline(indexes, p), reps)
    return [
        _row(
            "pipeline_baseline",
            size,
            reps,
            slow,
            seed,
            env,
            correct=correct,
            note="linear scan + merge sort; per query",
        ),
        _row(
            "pipeline_optimised",
            size,
            reps,
            fast,
            seed,
            env,
            correct=correct,
            note="inverted index + bounded heap; per query, semantic off",
        ),
    ]


def run_suite(
    jobs: list[Job], sizes: list[int], repetitions: int = 5, seed: int = 42, quadratic_cap: int = QUADRATIC_CAP
) -> list[dict[str, object]]:
    """Run every benchmark on nested snapshots; O(sum over sizes of the benchmark costs)."""
    env = environment()
    shuffled = list(jobs)
    random.Random(seed).shuffle(shuffled)
    rows: list[dict[str, object]] = []
    profiles = make_profiles(shuffled, seed)
    for size in sizes:
        snapshot = shuffled[:size]
        start = perf_counter()
        indexes = RuntimeIndexes.build(snapshot)
        rows.append(
            _row(
                "index_build",
                len(snapshot),
                1,
                [(perf_counter() - start) * 1000],
                seed,
                env,
                examined=len(snapshot),
                note="single build",
            )
        )
        rows += _bench_retrieval(indexes, profiles, len(snapshot), repetitions, seed, env)
        rows += _bench_topk(indexes, profiles, len(snapshot), repetitions, seed, env, quadratic_cap)
        rows += _bench_search(indexes, len(snapshot), repetitions, seed, env)
        rows += _bench_pipeline(indexes, profiles, len(snapshot), repetitions, seed, env)
    return rows
