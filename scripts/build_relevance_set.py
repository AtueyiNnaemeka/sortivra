#!/usr/bin/env python3
"""Create the labelling worksheet for the manual relevance set (PRD 13.3).

Labels are left null: relevance must be judged by a human with docs/relevance-rubric.md.
Dataset fields alone are not ground truth, so this script never fills labels itself.
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes  # noqa: E402
from sortivra.application.scoring import load_weights  # noqa: E402
from sortivra.domain.models import CandidateProfile  # noqa: E402
from sortivra.evaluation.relevance import build_profiles, pooled_candidates  # noqa: E402
from sortivra.infrastructure.repositories.database import session_factory  # noqa: E402
from sortivra.infrastructure.repositories.jobs import JobRepository  # noqa: E402

TECH_PROFILES = [
    ("AI Engineer", 2.0, ["python", "pytorch", "tensorflow", "machine learning", "deep learning", "nlp"]),
    ("Data Engineer", 3.0, ["python", "sql", "spark", "airflow", "etl", "kafka"]),
    ("Data Scientist", 2.0, ["python", "sql", "machine learning", "scikit-learn", "pandas", "data visualization"]),
]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profiles", type=int, default=20)
    parser.add_argument("--depth", type=int, default=15)
    parser.add_argument(
        "--append-tech",
        action="store_true",
        help="keep existing labels and add AI/data profiles (does not overwrite the file's labelled profiles)",
    )
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "evaluation" / "relevance_set.json")
    args = parser.parse_args()
    sessions, _ = session_factory()
    with sessions() as session:
        jobs = JobRepository(session).load_jobs()
    version, weights = load_weights(ROOT / "backend" / "config" / "scoring_v1.json")
    orchestrator = MatchingOrchestrator(RuntimeIndexes.build(jobs), weights, version)
    by_id = {job.job_id: job for job in jobs}
    entries = []
    if args.append_tech:
        existing = json.loads(args.out.read_text())
        entries = existing["profiles"]
        specs = [
            (f"P{len(entries) + i + 1:02d}", CandidateProfile(frozenset(skills), years, (role,), ("hà nội",)), "")
            for i, (role, years, skills) in enumerate(TECH_PROFILES)
            if role not in {e["target_roles"][0] for e in entries}
        ]
    else:
        specs = build_profiles(jobs, args.profiles)
    for profile_id, profile, seed_job in specs:
        candidates = pooled_candidates(orchestrator, profile, args.depth)
        entries.append(
            {
                "profile_id": profile_id,
                "seed_job_id": seed_job,
                "skills": sorted(profile.skills),
                "experience_years": profile.experience_years,
                "target_roles": list(profile.target_roles),
                "preferred_locations": list(profile.preferred_locations),
                "candidates": [
                    {
                        "job_id": job_id,
                        "title": by_id[job_id].title,
                        "skills": sorted(by_id[job_id].skills),
                        "label": None,
                    }
                    for job_id in candidates
                ],
            }
        )
    if args.append_tech:
        existing["profiles"] = entries
        args.out.write_text(json.dumps(existing, indent=2, ensure_ascii=False))
        print(f"appended tech profiles; total {len(entries)} -> {args.out}")
        return
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(
        json.dumps(
            {
                "scoring_version": version,
                "label_scale": {"2": "relevant", "1": "partially relevant", "0": "not relevant"},
                "profiles": entries,
            },
            indent=2,
            ensure_ascii=False,
        )
    )
    print(f"wrote {len(entries)} profiles x up to {args.depth} candidates -> {args.out}; fill every 'label' by hand")


if __name__ == "__main__":
    main()
