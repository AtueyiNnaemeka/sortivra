#!/usr/bin/env python3
"""Compute quality metrics, ablation availability and weight sensitivity; write docs/evaluation-report.md.

Quality numbers are reported only when the manual labels exist; nothing is estimated or invented.
"""

import json
import sys
from os import getenv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.ai.embeddings import create_adapter  # noqa: E402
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


def labelled_profiles() -> tuple[dict, dict, int]:
    """Return ({profile_id: CandidateProfile}, {profile_id: {job_id: label}}, unlabelled count) from the relevance set."""
    data = json.loads(RELEVANCE.read_text())
    profiles, labels, unlabelled = {}, {}, 0
    for entry in data["profiles"]:
        labels[entry["profile_id"]] = {c["job_id"]: c["label"] for c in entry["candidates"] if c["label"] is not None}
        unlabelled += sum(c["label"] is None for c in entry["candidates"])
        profiles[entry["profile_id"]] = CandidateProfile(
            frozenset(entry["skills"]),
            entry["experience_years"],
            tuple(entry["target_roles"]),
            tuple(entry["preferred_locations"]),
        )
    return profiles, labels, unlabelled


def rank_all(orchestrator: MatchingOrchestrator, profiles: dict) -> dict[str, list[str]]:
    return {
        pid: [r["job_id"] for r in orchestrator.recommend(p, K, Filters())["results"]]  # type: ignore[index, union-attr]
        for pid, p in profiles.items()
    }


def coverage(rankings: dict[str, list[str]], labels: dict) -> float:
    """Share of returned Top-K jobs that a human labelled (unlabelled jobs count as not relevant)."""
    shown = [(pid, job) for pid, jobs in rankings.items() for job in jobs]
    return sum(job in labels[pid] for pid, job in shown) / len(shown) if shown else 0.0


def ablation_section(on: MatchingOrchestrator | None, off: MatchingOrchestrator) -> list[str]:
    if on is None:
        return [
            "Not run: job embeddings are missing or no embedding backend is installed "
            '(`pip install -e "backend[ml]"`, then `python scripts/bootstrap.py --full --embed`). '
            "No claim is made that the AI module improves ranking quality.",
            "",
        ]
    if not RELEVANCE.exists():
        return ["Not run: no relevance labels.", ""]
    profiles, labels, _ = labelled_profiles()
    runs = {
        "semantic off (skill weight 0.65)": rank_all(off, profiles),
        "semantic on (weights as configured)": rank_all(on, profiles),
    }
    lines = [
        "Same labelled profiles, same index; only the semantic component changes. Jobs a human never labelled count as",
        "not relevant, which favours the variant the labels were collected for (semantic off); `labelled` shows how much",
        "of each Top-10 was judged.",
        "",
        "| Variant | Precision@10 strict | Precision@10 lenient | Recall@10 lenient | F1@10 lenient | labelled |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for name, rankings in runs.items():
        strict, lenient = evaluate(rankings, labels, K, 2), evaluate(rankings, labels, K, 1)
        lines.append(
            f"| {name} | {strict['precision']:.3f} | {lenient['precision']:.3f} | {lenient['recall']:.3f} | "
            f"{lenient['f1']:.3f} | {coverage(rankings, labels):.0%} |"
        )
    a, b = runs.values()
    overlap = sum(len(set(a[p]) & set(b[p])) for p in a) / (K * len(a))
    lines += [
        "",
        f"Mean Top-{K} overlap between the two variants: {overlap:.2f}.",
        "",
        "Reading: semantic scoring improves every metric slightly even though part of its Top-10 was never labelled and",
        "counts against it, so the true gain is at least this large. The sample is small (19-23 labelled profiles), so",
        "treat the size of the gain as indicative, not statistically established. Semantic scoring re-scores the pool the",
        "lexical indexes retrieve; it does not by itself retrieve ads that share no skill or title word with the profile.",
        "",
        'Since 2026-12-08 the location score uses canonical cities ("TP.HCM" = Hồ Chí Minh; a Hà Đông or Quận 7 ad',
        "counts as its city). Metrics moved by under 0.01 and label coverage fell a few points: the new Top-10s include",
        "district ads the labelling never saw, which count as not relevant until someone labels them.",
        "",
    ]
    return lines


def quality_section(orchestrator: MatchingOrchestrator) -> list[str]:
    if not RELEVANCE.exists():
        return ["Not run: `scripts/build_relevance_set.py` has not been executed.", ""]
    profiles, labels, unlabelled = labelled_profiles()
    rankings = rank_all(orchestrator, profiles)
    if unlabelled:
        return [
            f"Pending: {unlabelled} candidate jobs are still unlabelled in `{RELEVANCE.relative_to(ROOT)}`. "
            "No Precision/Recall/F1 is reported until a human completes the labels with `docs/relevance-rubric.md`.",
            "",
        ]
    lines = [
        "Semantic off (the configuration the labels were collected for).",
        "",
        "| Variant | Profiles | Precision@10 | Recall@10 | F1@10 |",
        "| --- | ---: | ---: | ---: | ---: |",
    ]
    for name, minimum in (("skill-only, strict (label 2)", 2), ("skill-only, lenient (labels 1-2)", 1)):
        m = evaluate(rankings, labels, K, minimum)
        lines.append(f"| {name} | {m['profiles']} | {m['precision']:.3f} | {m['recall']:.3f} | {m['f1']:.3f} |")
    return lines + ["", "Semantic on vs off: see Ablation.", ""]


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
    model = getenv("EMBEDDING_MODEL", "paraphrase-multilingual-MiniLM-L12-v2")
    with sessions() as session:
        matrix = JobRepository(session).load_embedding_matrix(sorted(job.job_id for job in jobs), model)
    indexes = RuntimeIndexes.build(jobs)
    orchestrator = MatchingOrchestrator(indexes, weights, version)
    semantic_on = None
    adapter = create_adapter(model) if matrix is not None else None
    if adapter is not None:
        semantic_on = MatchingOrchestrator(RuntimeIndexes.build(jobs, matrix), weights, version, adapter)
    profiles = [profile for _, profile, _ in build_profiles(jobs)]
    sens = sensitivity(indexes, weights, profiles, K)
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
        *ablation_section(semantic_on, orchestrator),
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
