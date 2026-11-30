#!/usr/bin/env python3
"""Compute quality metrics, ablation availability and weight sensitivity; write docs/evaluation-report.md.

Quality numbers are reported only when the manual labels exist; nothing is estimated or invented.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes  # noqa: E402
from sortivra.application.scoring import load_weights  # noqa: E402
from sortivra.domain.models import CandidateProfile, Filters  # noqa: E402
from sortivra.evaluation.quality_metrics import evaluate  # noqa: E402
from sortivra.evaluation.relevance import build_profiles, sensitivity  # noqa: E402
from sortivra.infrastructure.repositories.database import session_factory  # noqa: E402
from sortivra.infrastructure.repositories.jobs import JobRepository  # noqa: E402

RELEVANCE = ROOT / "data" / "evaluation" / "relevance_set.json"
BENCHMARK = ROOT / "data" / "benchmarks" / "latest.json"
REPORT = ROOT / "docs" / "evaluation-report.md"
K = 10


def quality_section(orchestrator: MatchingOrchestrator) -> list[str]:
    if not RELEVANCE.exists():
        return ["Not run: `scripts/build_relevance_set.py` has not been executed.", ""]
    data = json.loads(RELEVANCE.read_text())
    labels, rankings, unlabelled = {}, {}, 0
    for entry in data["profiles"]:
        labels[entry["profile_id"]] = {c["job_id"]: c["label"] for c in entry["candidates"] if c["label"] is not None}
        unlabelled += sum(c["label"] is None for c in entry["candidates"])
        profile = CandidateProfile(
            frozenset(entry["skills"]),
            entry["experience_years"],
            tuple(entry["target_roles"]),
            tuple(entry["preferred_locations"]),
        )
        rankings[entry["profile_id"]] = [r["job_id"] for r in orchestrator.recommend(profile, K, Filters())["results"]]  # type: ignore[index, union-attr]
    if unlabelled:
        return [
            f"Pending: {unlabelled} candidate jobs are still unlabelled in `{RELEVANCE.relative_to(ROOT)}`. "
            "No Precision/Recall/F1 is reported until a human completes the labels with `docs/relevance-rubric.md`.",
            "",
        ]
    lines = ["| Variant | Profiles | Precision@10 | Recall@10 | F1@10 |", "| --- | ---: | ---: | ---: | ---: |"]
    for name, minimum in (("skill-only, strict (label 2)", 2), ("skill-only, lenient (labels 1-2)", 1)):
        m = evaluate(rankings, labels, K, minimum)
        lines.append(f"| {name} | {m['profiles']} | {m['precision']:.3f} | {m['recall']:.3f} | {m['f1']:.3f} |")
    return lines + ["", "Skill+semantic is compared only once job embeddings exist (see Ablation).", ""]


def performance_section() -> list[str]:
    if not BENCHMARK.exists():
        return ["Not run: execute `python scripts/run_benchmarks.py`.", ""]
    data = json.loads(BENCHMARK.read_text())
    rows = data["results"]
    env = rows[0]["environment"]
    lines = [
        f"Run `{data['run_id']}`, seed {data['seed']}, Python {env['python']} on {env['platform']} ({env['machine']}).",
        "",
        "Per-query median / p95 in ms (pipeline and retrieval rows), `correct` = identical output to the baseline.",
        "",
        "| Algorithm | N | reps | median ms | p95 ms | comparisons | examined | correct |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for r in rows:
        lines.append(
            f"| {r['algorithm']} | {r['dataset_size']} | {r['repetitions']} | {r['median_ms']} | {r['p95_ms']} | "
            f"{r['comparisons']} | {r['records_examined']} | {r['correctness_passed']} |"
        )
    notes = sorted({r["note"] for r in rows if r["note"] and r["note"].startswith("skipped")})
    return lines + ([""] + [f"* {n}" for n in notes] if notes else []) + [""]


def main() -> None:
    sessions, _ = session_factory()
    with sessions() as session:
        jobs = JobRepository(session).load_jobs()
    version, weights = load_weights(ROOT / "backend" / "config" / "scoring_v1.json")
    indexes = RuntimeIndexes.build(jobs)
    orchestrator = MatchingOrchestrator(indexes, weights, version)
    profiles = [profile for _, profile, _ in build_profiles(jobs)]
    sens = sensitivity(indexes, weights, profiles, K)
    semantic = indexes.embeddings is not None
    out = [
        "# Evaluation report",
        "",
        f"Scoring `{version}`, weights {weights}, dataset {len(jobs)} jobs, seed 42.",
        "",
        "## Recommendation quality (PRD 13.3)",
        "",
        *quality_section(orchestrator),
        "## Ablation: semantic on vs off (PRD 13.4)",
        "",
        "Not run: no job embeddings are stored in this database (the sentence-transformers model has not been downloaded). "
        "No claim is made that the AI module improves ranking quality."
        if not semantic
        else "Embeddings present: rerun with SEMANTIC_ENABLED toggled.",
        "",
        "## Weight sensitivity",
        "",
        f"Mean Top-{K} overlap with the default ranking when one weight moves by ±0.05 (others renormalised), over {len(profiles)} profiles. "
        "1.0 means the ranking is unaffected.",
        "",
        "| Weight | Mean overlap |",
        "| --- | ---: |",
        *[f"| {name} | {value:.3f} |" for name, value in sens.items()],
        "",
        "Note: with semantic scoring off, the semantic weight is added to the skill weight, so the semantic row measures nearly the same shift as the skill row.",
        "",
        "## Performance (PRD 13.2)",
        "",
        *performance_section(),
    ]
    REPORT.write_text("\n".join(out))
    print(f"wrote {REPORT}")


if __name__ == "__main__":
    main()
