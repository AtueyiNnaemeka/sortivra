"""Ingestion worker: drains a FIFO queue off the request path (PRD 5.3)."""

from __future__ import annotations

import argparse
import csv
import json
from collections.abc import Callable
from pathlib import Path

from sortivra.ai.embeddings import EmbeddingAdapter, embedding_text, text_fingerprint
from sortivra.domain.skills import SkillNormaliser
from sortivra.infrastructure.ingestion.cleaning import clean_record
from sortivra.infrastructure.ingestion.dedupe import ContentDeduplicator
from sortivra.infrastructure.ingestion.queue import IngestionQueue
from sortivra.infrastructure.repositories.database import default_database_url, prepare_schema, session_factory
from sortivra.infrastructure.repositories.jobs import JobRepository
from sortivra.infrastructure.repositories.runs import RunRepository

ROOT = Path(__file__).resolve().parents[5]
EMBED_BATCH = 256


def _reject(path: Path, source: str, line: int, reason: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fresh = not path.exists()
    with path.open("a", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        if fresh:
            writer.writerow(["source", "line", "reason"])
        writer.writerow([source, line, reason])


def load_precomputed(repository: JobRepository, path: Path, model_name: str) -> int:
    """Import shipped vectors whose text fingerprint still matches the stored job; O(n*d) time and space."""
    import numpy as np

    data = np.load(path, allow_pickle=False)
    if str(data["model"]) != model_name:
        return 0
    job_ids = [str(x) for x in data["job_ids"]]  # read each npz member once: indexing data[...] re-decompresses it
    fingerprints = [str(x) for x in data["fingerprints"]]
    vectors = data["vectors"]
    jobs = {job.job_id: text_fingerprint(embedding_text(job)) for job in repository.load_jobs()}
    done = repository.embedded_fingerprints(model_name)
    keep = [
        i
        for i, (job_id, fp) in enumerate(zip(job_ids, fingerprints, strict=True))
        if jobs.get(job_id) == fp and done.get(job_id) != fp
    ]
    ids = [job_ids[i] for i in keep]
    repository.save_embeddings(
        {job_id: tuple(float(x) for x in vectors[i]) for job_id, i in zip(ids, keep, strict=True)},
        model_name,
        "1",
        {job_id: jobs[job_id] for job_id in ids},
    )
    repository.session.commit()
    return len(ids)


def embed_missing(
    repository: JobRepository, adapter: EmbeddingAdapter, model_name: str, model_version: str = "1"
) -> int:
    """Embed jobs lacking a current vector in O(n*d) time; skips jobs whose text fingerprint is unchanged."""
    done = repository.embedded_fingerprints(model_name)
    pending = [(job, text_fingerprint(embedding_text(job))) for job in repository.load_jobs()]
    pending = [(job, fp) for job, fp in pending if done.get(job.job_id) != fp]
    for start in range(0, len(pending), EMBED_BATCH):
        batch = pending[start : start + EMBED_BATCH]
        vectors = adapter.encode([embedding_text(job) for job, _ in batch])
        repository.save_embeddings(
            {job.job_id: vector for (job, _), vector in zip(batch, vectors, strict=True)},
            model_name,
            model_version,
            {job.job_id: fp for job, fp in batch},
        )
        repository.session.commit()
    return len(pending)


class IngestionWorker:
    """Single-process FIFO worker; tasks are JSONL file paths."""

    def __init__(
        self,
        sessions: Callable,
        normaliser: SkillNormaliser,
        dataset_version: str,
        adapter: EmbeddingAdapter | None = None,
        model_name: str = "",
        rejected_path: Path | None = None,
    ) -> None:
        self.queue: IngestionQueue[Path] = IngestionQueue()
        self.sessions, self.normaliser, self.dataset_version = sessions, normaliser, dataset_version
        self.adapter, self.model_name = adapter, model_name
        self.rejected_path = rejected_path or ROOT / "data" / "rejected" / "rejected.csv"

    def submit(self, source: Path) -> None:
        """Enqueue a file in O(1) time."""
        self.queue.enqueue(source)

    def run(self, limit: int | None = None) -> dict[str, int]:
        """Drain the queue in arrival order; O(n) in records plus O(n*d) when embedding."""
        totals = {"rows_read": 0, "rows_loaded": 0, "rows_rejected": 0}
        while (source := self.queue.dequeue()) is not None:
            for key, value in self._process(source, limit).items():
                totals[key] += value
        return totals

    def _process(self, source: Path, limit: int | None) -> dict[str, int]:
        with self.sessions() as session:
            repository, runs = JobRepository(session), RunRepository(session)
            task = runs.record_task(source.name)
            runs.update_task(task, "running")
            counts = {"rows_read": 0, "rows_loaded": 0, "rows_rejected": 0}
            try:
                dedupe = ContentDeduplicator(repository.known_fingerprints())
                with source.open(encoding="utf-8") as handle:
                    for number, line in enumerate(handle, 1):
                        if limit and counts["rows_loaded"] >= limit:
                            break
                        counts["rows_read"] += 1
                        reason = self._ingest_line(line, repository, dedupe)
                        if reason:
                            counts["rows_rejected"] += 1
                            _reject(self.rejected_path, source.name, number, reason)
                        else:
                            counts["rows_loaded"] += 1
                        if counts["rows_loaded"] % 1000 == 0:
                            session.flush()
                session.commit()
                if self.adapter is not None:
                    embed_missing(repository, self.adapter, self.model_name)
                runs.update_task(task, "done", **counts)
            except Exception:
                session.rollback()
                runs.update_task(task, "failed", **counts)
                raise
            return counts

    def _ingest_line(self, line: str, repository: JobRepository, dedupe: ContentDeduplicator) -> str | None:
        try:
            raw = json.loads(line)
        except json.JSONDecodeError:
            return "malformed JSON"
        record, reason = clean_record(raw, self.normaliser, self.dataset_version)
        if record is None:
            return reason
        if dedupe.is_duplicate(record["title"], record["company"], record["description"]):
            return "duplicate content"
        repository.upsert(record)
        return None


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingest canonical JSONL into the database")
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--embed", action="store_true", help="also generate job embeddings")
    args = parser.parse_args()
    from os import getenv

    sessions, engine = session_factory()
    prepare_schema(engine)
    normaliser = SkillNormaliser(json.loads((ROOT / "backend" / "config" / "skill_aliases.json").read_text()))
    model = getenv("EMBEDDING_MODEL", "paraphrase-multilingual-MiniLM-L12-v2")
    adapter = None
    if args.embed:
        from sortivra.ai.embeddings import create_adapter

        adapter = create_adapter(model)
    worker = IngestionWorker(sessions, normaliser, getenv("DATASET_VERSION", "vietjobs-2026-11"), adapter, model)
    for file in args.files:
        worker.submit(file)
    print(f"database={default_database_url()} {worker.run(args.limit)}")


if __name__ == "__main__":
    main()
