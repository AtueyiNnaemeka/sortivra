"""Split sortivra.db into the two SQLite files the Cloud Run image bakes in (deploy/data/, git-ignored).

- jobs.db: the job catalogue (jobs, skills, job_skills, job_embeddings). Read-only at run time (JOBS_DATABASE_URL).
- app.db:  everything a visitor writes (runs, votes, consented profiles), shipped empty except for the benchmark
           results the Insights page shows. Small, so the first write copies only a few KB into memory.

No local test runs, votes or profiles are shipped. Usage: python scripts/make_deploy_db.py [path/to/sortivra.db]
"""

from __future__ import annotations

import shutil
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VISITOR = ("match_feedback", "recommendation_items", "recommendation_runs", "candidate_profiles", "ingestion_tasks")


def build(source: Path, target: Path, empty: tuple[str, ...]) -> None:
    shutil.copyfile(source, target)
    with sqlite3.connect(target) as db:
        present = {name for (name,) in db.execute("select name from sqlite_master where type = 'table'")}
        for table in empty:  # children before parents, so foreign keys never point at deleted rows
            if table in present:
                db.execute(f'delete from "{table}"')  # noqa: S608 - fixed table names, not user input
    with sqlite3.connect(target) as db:
        db.execute("vacuum")


def main() -> None:
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "sortivra.db"
    out = ROOT / "deploy" / "data"
    out.mkdir(parents=True, exist_ok=True)
    build(source, out / "jobs.db", VISITOR + ("benchmark_runs",))
    build(source, out / "app.db", VISITOR + ("job_skills", "job_embeddings", "jobs", "skills"))
    with sqlite3.connect(out / "jobs.db") as db:
        jobs, vectors = (db.execute(f'select count(*) from "{t}"').fetchone()[0] for t in ("jobs", "job_embeddings"))
    with sqlite3.connect(out / "app.db") as db:
        benchmarks = db.execute("select count(*) from benchmark_runs").fetchone()[0]
    for name in ("jobs.db", "app.db"):
        print(f"{name}: {(out / name).stat().st_size / 1e6:.1f} MB")
    print(f"jobs {jobs}, vectors {vectors}, benchmark rows {benchmarks}")
    if not jobs or vectors != jobs:
        sys.exit("jobs.db is incomplete: run scripts/bootstrap.py --full --embed first (see README)")


if __name__ == "__main__":
    main()
