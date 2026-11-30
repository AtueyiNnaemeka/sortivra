#!/usr/bin/env python3
"""Export stored job vectors of the sample jobs to data/sample/sample_dev.embeddings.npz (float16).

Run after `python scripts/bootstrap.py --embed` on a sample-only database. The file lets users enable
semantic scoring without spending ~20 minutes embedding 5,000 jobs.
"""

import json
import sys
from os import getenv
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.infrastructure.repositories.database import JobEmbeddingRecord, session_factory  # noqa: E402
from sqlalchemy import select  # noqa: E402


def main() -> None:
    model = getenv("EMBEDDING_MODEL", "paraphrase-multilingual-MiniLM-L12-v2")
    wanted = {json.loads(line)["job_id"] for line in (ROOT / "data/sample/sample_dev.jsonl").open(encoding="utf-8")}
    sessions, _ = session_factory()
    with sessions() as session:
        rows = [
            r
            for r in session.scalars(select(JobEmbeddingRecord).where(JobEmbeddingRecord.model_name == model))
            if r.job_id in wanted
        ]
    rows.sort(key=lambda r: r.job_id)
    out = ROOT / "data" / "sample" / "sample_dev.embeddings.npz"
    np.savez_compressed(
        out,
        model=model,
        job_ids=np.array([r.job_id for r in rows]),
        fingerprints=np.array([r.text_fingerprint for r in rows]),
        vectors=np.stack([np.frombuffer(r.vector, dtype="<f4") for r in rows]).astype(np.float16),
    )
    print(f"exported {len(rows)} vectors -> {out} ({out.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
