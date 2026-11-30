"""Shared fixtures: a small deterministic job set ingested through the real worker."""

import json
from pathlib import Path

import pytest
from sortivra.domain.skills import SkillNormaliser
from sortivra.infrastructure.ingestion.worker import IngestionWorker
from sortivra.infrastructure.repositories.database import Base, session_factory

ROOT = Path(__file__).resolve().parents[2]


def make_jobs() -> list[dict]:
    rows = []
    titles = ["Data Engineer", "Backend Developer", "Accountant", "Data Analyst", "Sales Executive", "DevOps Engineer"]
    skill_pool = [
        ["python", "sql", "etl", "airflow"],
        ["python", "django", "postgresql"],
        ["excel", "accounting"],
        ["sql", "excel", "python"],
        ["sales", "english"],
        ["docker", "kubernetes", "python"],
    ]
    for i in range(30):
        slot = i % 6
        rows.append(
            {
                "job_id": f"T-{i:03d}",
                "title": f"{titles[slot]} {i}",
                "company": f"Co {i}",
                "location": ["hà nội, Việt Nam", "hồ chí minh, Việt Nam", "đà nẵng, Việt Nam"][i % 3],
                "salary_text": f"{10 + i} triệu",
                "salary_min": (10 + i) * 1_000_000.0,
                "salary_max": (20 + i) * 1_000_000.0,
                "description": f"Description of job {i} about {titles[slot]}",
                "requirements": "2 years",
                "skills": skill_pool[slot] if i % 7 else [],
                "category": ["it", "finance", "sales"][i % 3],
                "employment_type": ["full-time", "part-time"][i % 2],
                "work_mode": ["remote", None, "hybrid"][i % 3],
                "experience_min": float(i % 5) if i % 4 else None,
                "dataset_version": "test",
            }
        )
    return rows


@pytest.fixture(scope="session")
def aliases() -> dict[str, str]:
    return json.loads((ROOT / "backend" / "config" / "skill_aliases.json").read_text())


@pytest.fixture
def normaliser(aliases) -> SkillNormaliser:
    return SkillNormaliser(aliases)


@pytest.fixture
def database_url(tmp_path) -> str:
    return f"sqlite:///{tmp_path / 'test.db'}"


@pytest.fixture
def seeded(tmp_path, database_url, normaliser):
    """(database_url, sessions) with 30 jobs ingested through the worker."""
    sessions, engine = session_factory(database_url)
    Base.metadata.create_all(engine)
    source = tmp_path / "jobs.jsonl"
    source.write_text("\n".join(json.dumps(row) for row in make_jobs()) + "\n")
    worker = IngestionWorker(sessions, normaliser, "test", rejected_path=tmp_path / "rejected.csv")
    worker.submit(source)
    counts = worker.run()
    assert counts["rows_loaded"] == 30
    return database_url, sessions
