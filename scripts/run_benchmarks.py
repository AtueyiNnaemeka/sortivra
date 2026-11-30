#!/usr/bin/env python3
"""Run the benchmark suite on nested snapshots and write JSON, CSV and database rows."""

import argparse
import csv
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.evaluation.benchmark_runner import default_sizes, run_suite  # noqa: E402
from sortivra.infrastructure.repositories.database import prepare_schema, session_factory  # noqa: E402
from sortivra.infrastructure.repositories.jobs import JobRepository  # noqa: E402
from sortivra.infrastructure.repositories.runs import RunRepository  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repetitions", type=int, default=5)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--sizes", type=int, nargs="*", help="override snapshot sizes")
    parser.add_argument("--out", type=Path, default=ROOT / "data" / "benchmarks")
    parser.add_argument("--no-db", action="store_true", help="do not store rows (the Insights API reads the database)")
    args = parser.parse_args()
    sessions, engine = session_factory()
    prepare_schema(engine)
    with sessions() as session:
        jobs = JobRepository(session).load_jobs()
    sizes = args.sizes or default_sizes(len(jobs))
    print(f"benchmarking {len(jobs)} jobs, sizes={sizes}, repetitions={args.repetitions}, seed={args.seed}", flush=True)
    rows = run_suite(jobs, sizes, args.repetitions, args.seed)
    run_id = str(uuid4())
    args.out.mkdir(parents=True, exist_ok=True)
    payload = {"run_id": run_id, "created_at": datetime.now(UTC).isoformat(), "seed": args.seed, "results": rows}
    for name in (f"{run_id}.json", "latest.json"):
        (args.out / name).write_text(json.dumps(payload, indent=2, ensure_ascii=False))
    columns = [
        "algorithm",
        "dataset_size",
        "repetitions",
        "median_ms",
        "p95_ms",
        "comparisons",
        "records_examined",
        "correctness_passed",
        "note",
    ]
    with (args.out / "latest.csv").open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    if not args.no_db:
        with sessions() as session:
            RunRepository(session).save_benchmarks(run_id, rows)
    failures = [r for r in rows if r["correctness_passed"] is False]
    print(f"run_id={run_id} rows={len(rows)} correctness_failures={len(failures)} -> {args.out}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
