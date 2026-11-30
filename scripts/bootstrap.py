#!/usr/bin/env python3
"""One-command data setup: create tables and load jobs if the database is empty.

python scripts/bootstrap.py            # loads the bundled 5,000-job sample (no download needed)
python scripts/bootstrap.py --full     # loads data/processed/vietjobs.jsonl (see README to build it)
python scripts/bootstrap.py --embed    # also generate semantic vectors (needs the [ml] extra)
"""

import argparse
import json
import sys
from os import getenv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.domain.skills import SkillNormaliser  # noqa: E402
from sortivra.infrastructure.ingestion.worker import IngestionWorker, embed_missing, load_precomputed  # noqa: E402
from sortivra.infrastructure.repositories.database import (  # noqa: E402
    JobRecord,
    default_database_url,
    prepare_schema,
    session_factory,
)
from sortivra.infrastructure.repositories.jobs import JobRepository  # noqa: E402
from sqlalchemy import func, select  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--full", action="store_true", help="load the full cleaned dataset instead of the sample")
    parser.add_argument("--embed", action="store_true", help="generate job embeddings for semantic scoring")
    parser.add_argument("--force", action="store_true", help="ingest even if the database already has jobs")
    args = parser.parse_args()
    sessions, engine = session_factory()
    prepare_schema(engine)
    print(f"database: {default_database_url()}")
    with sessions() as session:
        existing = session.scalar(select(func.count()).select_from(JobRecord))
    source = ROOT / "data" / ("processed/vietjobs.jsonl" if args.full else "sample/sample_dev.jsonl")
    model = getenv("EMBEDDING_MODEL", "paraphrase-multilingual-MiniLM-L12-v2")
    if existing and not args.force:
        print(f"{existing} jobs already loaded; skipping ingestion (use --force to reload)")
    else:
        if not source.exists():
            sys.exit(f"missing {source}; see README 'Build the full dataset'")
        normaliser = SkillNormaliser(json.loads((ROOT / "backend/config/skill_aliases.json").read_text()))
        worker = IngestionWorker(sessions, normaliser, getenv("DATASET_VERSION", "vietjobs-2026-11"))
        worker.submit(source)
        print("ingested:", worker.run())
    shipped = ROOT / "data" / "sample" / "sample_dev.embeddings.npz"
    if shipped.exists():
        with sessions() as session:
            loaded = load_precomputed(JobRepository(session), shipped, model)
        if loaded:
            print(f"loaded {loaded} shipped semantic vectors")
    if args.embed:
        from sortivra.ai.embeddings import create_adapter

        adapter = create_adapter(model)
        if adapter is None:
            sys.exit('no embedding backend installed: pip install -e "backend[ml]"')
        with sessions() as session:
            done = embed_missing(JobRepository(session), adapter, model)
        print(f"embedded {done} jobs with {model}")


if __name__ == "__main__":
    main()
