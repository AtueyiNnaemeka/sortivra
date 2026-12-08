import json

import numpy as np
import pytest
from sortivra.domain.salary import parse_salary
from sortivra.infrastructure.ingestion.cleaning import clean_record
from sortivra.infrastructure.ingestion.dedupe import ContentDeduplicator
from sortivra.infrastructure.ingestion.queue import IngestionQueue
from sortivra.infrastructure.ingestion.worker import IngestionWorker, embed_missing
from sortivra.infrastructure.repositories.jobs import JobRepository


def test_aliases_resolve_and_case_fold(normaliser):
    assert normaliser.normalise("JS") == "javascript"
    assert normaliser.normalise("  Python ") == "python"
    assert normaliser.normalise("py") == normaliser.normalise("Python")
    assert normaliser.normalise_many(["a", "SQL", "sql", " "]) == frozenset({"sql"})  # drops <2 chars, dedupes


@pytest.mark.parametrize(
    "text,expected",
    [
        ("negotiable", (None, None, None)),
        ("0.0 triệu", (None, None, "VND")),
        ("25.0 - 40.0 triệu", (25e6, 40e6, "VND")),
        ("15 triệu", (15e6, 15e6, "VND")),
        ("", (None, None, None)),
        ("garbage", (None, None, None)),
    ],
)
def test_parse_salary(text, expected):
    assert parse_salary(text) == expected


def test_clean_record_rules(normaliser):
    record, reason = clean_record(
        {
            "job_id": "1",
            "title": "  <b>Data</b>  Engineer ",
            "skills": ["JS", "py", "x"],
            "description": "a&amp;b\x07c",
            "salary_text": "negotiable",
        },
        normaliser,
        "v",
    )
    assert reason is None and record["title"] == "Data Engineer"
    assert record["skills"] == ["javascript", "python"] and record["description"] == "a&b c"
    assert record["salary_min"] is None and record["dataset_version"] == "v"
    assert clean_record({"job_id": "1", "title": "x"}, normaliser)[0] is None  # no description or skills
    assert clean_record({"title": "x", "description": "d"}, normaliser)[1]  # no id


def test_clean_record_detects_work_mode(normaliser):
    record, _ = clean_record({"job_id": "1", "title": "Remote dev", "description": "d"}, normaliser)
    assert record["work_mode"] == "remote"


def test_dedupe_and_queue_fifo():
    dedupe = ContentDeduplicator()
    assert not dedupe.is_duplicate("A", "co", "d")
    assert dedupe.is_duplicate(" a ", "CO", "D")
    queue = IngestionQueue()
    for i in range(3):
        queue.enqueue(i)
    assert [queue.dequeue() for _ in range(4)] == [0, 1, 2, None]


def test_worker_rejects_and_logs(tmp_path, database_url, normaliser):
    from sortivra.infrastructure.repositories.database import Base, session_factory

    sessions, engine = session_factory(database_url)
    Base.metadata.create_all(engine)
    source = tmp_path / "in.jsonl"
    good = {"job_id": "1", "title": "A", "description": "d"}
    lines = [
        json.dumps(good),
        json.dumps({"job_id": "2", "title": "A", "description": "d"}),
        "{not json",
        json.dumps({"job_id": "3", "description": "no title"}),
    ]
    source.write_text("\n".join(lines))
    rejected = tmp_path / "rej.csv"
    worker = IngestionWorker(sessions, normaliser, "v", rejected_path=rejected)
    worker.submit(source)
    assert worker.run() == {"rows_read": 4, "rows_loaded": 1, "rows_rejected": 3}
    text = rejected.read_text()
    assert "duplicate content" in text and "malformed JSON" in text and "requires job_id" in text
    worker.submit(source)  # re-ingesting is idempotent: known fingerprints are all duplicates
    assert worker.run()["rows_loaded"] == 0


class FakeAdapter:
    dimension = 8

    def encode(self, texts):
        vectors = []
        for text in texts:
            rng = np.random.default_rng(abs(hash(text)) % 2**32)
            vectors.append(tuple(float(x) for x in rng.normal(size=self.dimension)))
        return vectors


def test_embeddings_persisted_once(seeded):
    _, sessions = seeded
    with sessions() as session:
        repository = JobRepository(session)
        assert embed_missing(repository, FakeAdapter(), "fake") == 30
        assert embed_missing(repository, FakeAdapter(), "fake") == 0  # unchanged text is never re-embedded
        ids = sorted(job.job_id for job in repository.load_jobs())
        matrix = repository.load_embedding_matrix(ids, "fake")
        assert matrix.shape == (30, 8) and matrix.dtype == np.float32
        assert repository.load_embedding_matrix(ids + ["ghost"], "fake") is None


def test_shipped_vectors_load_only_when_fingerprints_match(seeded, tmp_path):
    from sortivra.ai.embeddings import embedding_text, text_fingerprint
    from sortivra.infrastructure.ingestion.worker import load_precomputed

    _, sessions = seeded
    with sessions() as session:
        repository = JobRepository(session)
        jobs = sorted(repository.load_jobs(), key=lambda job: job.job_id)
        fingerprints = [text_fingerprint(embedding_text(job)) for job in jobs]
        fingerprints[0] = "stale"  # a changed job must not receive an outdated vector
        path = tmp_path / "vectors.npz"
        np.savez_compressed(
            path,
            model="fake",
            job_ids=np.array([j.job_id for j in jobs]),
            fingerprints=np.array(fingerprints),
            vectors=np.ones((len(jobs), 4), dtype=np.float16),
        )
        assert load_precomputed(repository, path, "other-model") == 0
        assert load_precomputed(repository, path, "fake") == len(jobs) - 1
        assert load_precomputed(repository, path, "fake") == 0  # idempotent


def test_create_adapter_returns_none_without_backend(monkeypatch):
    from sortivra.ai import embeddings

    monkeypatch.setattr(embeddings, "find_spec", lambda name: None)
    assert embeddings.create_adapter("m") is None


def test_prepare_schema_adds_missing_columns_to_an_old_database(tmp_path):
    from sortivra.infrastructure.repositories.database import prepare_schema
    from sqlalchemy import create_engine, inspect, text

    engine = create_engine(f"sqlite:///{tmp_path / 'old.db'}")
    with engine.begin() as connection:  # a profile table from before the summary column existed
        connection.execute(
            text("CREATE TABLE candidate_profiles (candidate_id VARCHAR PRIMARY KEY, profile_version INTEGER)")
        )
        connection.execute(text("INSERT INTO candidate_profiles VALUES ('keep-me', 3)"))
    prepare_schema(engine)
    columns = {c["name"] for c in inspect(engine).get_columns("candidate_profiles")}
    assert "summary" in columns  # only nullable columns are added; NOT NULL ones need a real migration
    with engine.connect() as connection:
        assert connection.execute(text("SELECT profile_version FROM candidate_profiles")).scalar() == 3


def test_cities_of_cleans_scraped_location_noise():
    from sortivra.domain.locations import cities_of

    assert cities_of("hà nội, Việt Nam") == ["hà nội"]
    # the last part is not always the country
    assert cities_of("['hà nội', 'hồ chí minh']") == ["hà nội", "hồ chí minh"]
    assert cities_of("thủ đức - tp hcm") == ["hồ chí minh"]
    assert cities_of("tp.hcm") == cities_of("thành phố hồ chí minh") == cities_of("Sài Gòn") == ["hồ chí minh"]
    assert cities_of("hà nội/hồ chí minh") == cities_of("hà nội & hồ chí minh") == ["hà nội", "hồ chí minh"]
    assert cities_of("'hoà bình']") == cities_of("hòa bình") == ["hòa bình"]
    assert cities_of("bắc ninh: lô 5") == ["bắc ninh"]
    assert cities_of("quận 7") == ["quận 7", "hồ chí minh"]  # a district also counts as its city
    assert cities_of("Hà Đông") == ["hà đông", "hà nội"]
    assert cities_of("Hai Bà Trưng, Hà Nội") == ["hai bà trưng", "hà nội"]
    assert cities_of("Nha Trang") == ["nha trang", "khánh hòa"]
    assert cities_of("176/1 -176/3") == [] and cities_of("'kcn tân quang") == [] and cities_of(None) == []
    assert cities_of("hà nội, hà nội, Việt Nam") == ["hà nội"]
