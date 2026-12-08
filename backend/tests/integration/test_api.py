import io
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sortivra.api.deps import Settings
from sortivra.main import create_app
from sqlalchemy import create_engine, text

PROFILE = {
    "skills": ["Python", "SQL", "ETL"],
    "experience_years": 3,
    "target_roles": ["Data Engineer"],
    "preferred_locations": ["hà nội"],
    "preferred_work_modes": ["hybrid", "remote"],
}


@pytest.fixture
def client(seeded):
    url, _ = seeded
    with TestClient(create_app(Settings(admin_token="secret"), url, background_load=False)) as test_client:
        yield test_client


def error_of(response, status, code):
    assert response.status_code == status, response.text
    body = response.json()
    assert body["error"]["code"] == code and body["request_id"] and "Traceback" not in response.text
    return body


def test_health_and_request_id(client):
    response = client.get("/api/v1/health")
    assert response.json()["status"] == "ready" and response.json()["jobs_indexed"] == 30
    assert response.headers["X-Request-ID"]


def test_503_until_indexes_are_built(seeded):
    app = create_app(Settings(), seeded[0], background_load=True)
    error_of(TestClient(app).get("/api/v1/health"), 503, "INDEX_NOT_READY")  # lifespan not started => not ready


def test_recommendations_contract_and_ordering(client):
    response = client.post("/api/v1/recommendations", json={"profile": PROFILE, "k": 5})
    body = response.json()
    assert response.status_code == 200 and body["returned"] == len(body["results"]) <= 5
    scores = [item["total_score"] for item in body["results"]]
    assert scores == sorted(scores, reverse=True) and all(0 <= s <= 1 for s in scores)
    ids = [item["job_id"] for item in body["results"]]
    assert len(set(ids)) == len(ids)
    assert [item["rank"] for item in body["results"]] == list(range(1, len(ids) + 1))
    assert all(isinstance(item["entry_level"], bool) for item in body["results"])
    assert all(row["jobs"] >= row["unlocks"] >= 0 for row in body["learn_next"]) and len(body["learn_next"]) <= 5
    assert set(body["timings_ms"]) == {"embed", "retrieve", "score", "topk", "assemble", "learn", "total"}
    top = body["results"][0]
    assert set(top["breakdown"]) == {"skill", "semantic", "experience", "role", "location"}
    assert set(top["matched_skills"]) <= {"python", "sql", "etl"} and top["matched_skills"]


def test_ties_break_by_ascending_job_id(client):
    body = client.post("/api/v1/recommendations", json={"profile": {"skills": ["python"]}, "k": 50}).json()
    keys = [(-item["total_score"], item["job_id"]) for item in body["results"]]
    assert keys == sorted(keys)


def test_filters_are_never_violated(client):
    body = client.post(
        "/api/v1/recommendations",
        json={
            "profile": PROFILE,
            "k": 50,
            "filters": {
                "category": ["IT"],
                "employment_type": ["full-time"],
                "salary_min": 12_000_000,
                "salary_max": 30_000_000,
            },
        },
    ).json()
    assert body["results"]
    for item in body["results"]:
        job = client.get(f"/api/v1/jobs/{item['job_id']}").json()
        assert job["category"] == "it" and job["employment_type"] == "full-time"
        assert 12_000_000 <= job["salary_min"] <= 30_000_000


def test_empty_pool_and_fewer_than_k(client):
    body = client.post("/api/v1/recommendations", json={"profile": {"skills": ["no-such-skill"]}, "k": 10}).json()
    assert body["results"] == [] and body["pool_size"] == 0
    few = client.post("/api/v1/recommendations", json={"profile": {"skills": ["airflow"]}, "k": 50}).json()
    assert 0 < few["returned"] < 50


def test_validation_errors(client):
    for payload, field in [
        ({"profile": PROFILE, "k": 51}, "k"),
        ({"profile": PROFILE, "k": 0}, "k"),
        ({"profile": {"skills": []}}, "profile"),
        ({"profile": {"skills": ["s"] * 61}}, "profile.skills"),
        ({}, "body"),
    ]:
        body = error_of(client.post("/api/v1/recommendations", json=payload), 422, "VALIDATION_ERROR")
        assert any(f["field"].startswith(field) or field == "body" for f in body["error"]["fields"])
    error_of(
        client.post("/api/v1/recommendations", content="{bad", headers={"content-type": "application/json"}),
        422,
        "VALIDATION_ERROR",
    )


def test_suggestions(client):
    items = client.get("/api/v1/skills/suggest?q=py").json()["items"]
    assert items[0] == {"canonical_name": "python", "alias_matched": "py"}
    assert client.get("/api/v1/titles/suggest?q=data").json()["items"][0].startswith("Data")
    error_of(client.get("/api/v1/skills/suggest?q=p"), 422, "VALIDATION_ERROR")
    error_of(client.get("/api/v1/skills/suggest?q=py&limit=9"), 422, "VALIDATION_ERROR")


def test_filters_meta(client):
    meta = client.get("/api/v1/filters/meta").json()
    assert {c["value"] for c in meta["categories"]} == {"it", "finance", "sales"}
    assert meta["salary_min"] == 10_000_000 and meta["locations"][0]["count"] >= 10


def test_job_detail_and_run_breakdown(client):
    run = client.post("/api/v1/recommendations", json={"profile": PROFILE, "k": 3}).json()
    top = run["results"][0]
    detail = client.get(f"/api/v1/jobs/{top['job_id']}", params={"run_id": run["run_id"]}).json()
    assert detail["breakdown"] == top["breakdown"] and detail["total_score"] == pytest.approx(
        top["total_score"], abs=1e-5
    )
    assert detail["matched_skills"] == top["matched_skills"]
    error_of(client.get("/api/v1/jobs/NOPE"), 404, "NOT_FOUND")
    error_of(client.get("/api/v1/nothing-here"), 404, "NOT_FOUND")


def test_profile_consent_versions_and_candidate_recommendations(client):
    memory = client.post("/api/v1/candidates/profile", json={**PROFILE, "consent_stored": False}).json()
    again = client.post("/api/v1/candidates/profile", json={**PROFILE, "candidate_id": memory["candidate_id"]}).json()
    assert memory["profile_version"] == 1 and again["profile_version"] == 2
    ok = client.post("/api/v1/recommendations", json={"candidate_id": memory["candidate_id"], "k": 3})
    assert ok.status_code == 200 and ok.json()["returned"] > 0
    stored = client.post("/api/v1/candidates/profile", json={**PROFILE, "consent_stored": True}).json()
    client.post(
        "/api/v1/candidates/profile", json={**PROFILE, "consent_stored": True, "candidate_id": stored["candidate_id"]}
    )
    second = client.post(
        "/api/v1/candidates/profile", json={**PROFILE, "consent_stored": True, "candidate_id": stored["candidate_id"]}
    ).json()
    assert second["profile_version"] == 3
    assert client.post("/api/v1/recommendations", json={"candidate_id": stored["candidate_id"]}).status_code == 200
    error_of(client.post("/api/v1/recommendations", json={"candidate_id": "ghost"}), 404, "NOT_FOUND")
    error_of(
        client.post("/api/v1/recommendations", json={"candidate_id": "x", "profile": PROFILE}), 422, "VALIDATION_ERROR"
    )


def test_cv_parse(client):
    cv = b"Experienced engineer, 4 years. Python, SQL and Airflow. Also JS."
    body = client.post("/api/v1/cv/parse", files={"file": ("cv.txt", cv)}).json()
    assert {"python", "sql", "javascript"} <= set(body["skills"]) and body["years_estimate"] == 4.0
    error_of(client.post("/api/v1/cv/parse", files={"file": ("cv.exe", b"x")}), 400, "BAD_REQUEST")
    error_of(client.post("/api/v1/cv/parse", files={"file": ("cv.pdf", b"garbage")}), 400, "BAD_REQUEST")
    error_of(
        client.post("/api/v1/cv/parse", files={"file": ("cv.txt", io.BytesIO(b"a" * (5 * 1024 * 1024 + 1)))}),
        413,
        "FILE_TOO_LARGE",
    )


def test_rate_limit(seeded):
    app = create_app(Settings(rate_limit_per_minute=3), seeded[0], background_load=False)
    with TestClient(app) as limited:
        codes = [limited.post("/api/v1/recommendations", json={"profile": PROFILE}).status_code for _ in range(4)]
        assert codes == [200, 200, 200, 429]
        error_of(limited.post("/api/v1/recommendations", json={"profile": PROFILE}), 429, "RATE_LIMITED")
        assert limited.get("/api/v1/skills/suggest?q=py").status_code == 200  # autocomplete is exempt


def test_benchmark_admin_flow(client):
    error_of(client.post("/api/v1/benchmarks"), 404, "NOT_FOUND")
    error_of(client.post("/api/v1/benchmarks", headers={"X-Admin-Token": "wrong"}), 404, "NOT_FOUND")
    error_of(client.get("/api/v1/benchmarks/latest"), 404, "NOT_FOUND")
    started = client.post("/api/v1/benchmarks", headers={"X-Admin-Token": "secret"})
    assert started.status_code == 200 and started.json()["status"] == "queued"
    for _ in range(100):  # the benchmark runs as a background task
        response = client.get("/api/v1/benchmarks/latest")
        if response.status_code == 200 and response.json()["status"] == "done":
            break
        time.sleep(0.1)
    latest = response.json()
    assert latest["status"] == "done" and latest["run_id"] == started.json()["run_id"]
    assert {r["algorithm"] for r in latest["results"]} >= {"pipeline_optimised", "heap_top_k"}
    assert client.get(f"/api/v1/benchmarks/{latest['run_id']}").json()["run_id"] == latest["run_id"]


def test_unexpected_errors_hide_details(seeded, monkeypatch):
    app = create_app(Settings(), seeded[0], background_load=False)
    with TestClient(app, raise_server_exceptions=False) as safe:
        monkeypatch.setattr(app.state.services.orchestrator, "recommend", lambda *a, **k: 1 / 0)
        body = error_of(safe.post("/api/v1/recommendations", json={"profile": PROFILE}), 500, "INTERNAL_ERROR")
        assert "division" not in str(body)


def test_semantic_path_with_embeddings(seeded):
    """Job vectors persisted offline + an embedding adapter => semantic score participates and is cached."""
    from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes
    from sortivra.application.scoring import load_weights
    from sortivra.domain.models import CandidateProfile, Filters
    from sortivra.infrastructure.repositories.jobs import JobRepository

    from tests.unit.test_domain_and_ingestion import FakeAdapter

    _, sessions = seeded
    adapter, calls = FakeAdapter(), []
    original = adapter.encode
    adapter.encode = lambda texts: (calls.append(1), original(texts))[1]
    with sessions() as session:
        repository = JobRepository(session)
        jobs = repository.load_jobs()
        matrix = np.stack(
            [
                np.asarray(adapter.encode(["x" + job.job_id])[0], dtype=np.float32)
                for job in sorted(jobs, key=lambda j: j.job_id)
            ]
        )
    from pathlib import Path

    version, weights = load_weights(Path(__file__).resolve().parents[2] / "config" / "scoring_v1.json")
    orchestrator = MatchingOrchestrator(RuntimeIndexes.build(jobs, matrix), weights, version, adapter)
    profile = CandidateProfile(frozenset({"python"}), candidate_id="c1", profile_version=1)
    calls.clear()
    first = orchestrator.recommend(profile, 5, Filters())
    second = orchestrator.recommend(profile, 5, Filters())
    assert len(calls) == 1 and orchestrator.semantic_enabled  # second request hit the F13 cache
    assert any(item["breakdown"]["semantic"] > 0 for item in first["results"])
    assert first["results"] == second["results"]


def test_role_only_profile_returns_matches_by_title(client):
    body = client.post("/api/v1/recommendations", json={"profile": {"target_roles": ["Data Engineer"]}, "k": 5}).json()
    assert body["returned"] > 0 and all(item["breakdown"]["skill"] == 0 for item in body["results"])
    assert body["results"][0]["breakdown"]["role"] == pytest.approx(
        2 / 3, abs=1e-5
    )  # "Data Engineer N" vs "Data Engineer"
    assert body["results"][0]["title"].startswith("Data Engineer")
    assert body["results"][0]["matched_skills"] == []


def test_summary_is_accepted_and_stored(client):
    stored = client.post(
        "/api/v1/candidates/profile", json={**PROFILE, "summary": "I love data", "consent_stored": True}
    ).json()
    ok = client.post("/api/v1/recommendations", json={"candidate_id": stored["candidate_id"], "k": 2})
    assert ok.status_code == 200
    error_of(
        client.post("/api/v1/recommendations", json={"profile": {**PROFILE, "summary": "x" * 1001}}),
        422,
        "VALIDATION_ERROR",
    )


def test_root_redirects_to_docs_and_cors_lists(seeded):
    settings = Settings(frontend_origin="http://a.test, http://b.test")
    with TestClient(create_app(settings, seeded[0], background_load=False)) as c:
        assert c.get("/", follow_redirects=False).headers["location"] == "/docs"
        for origin in ("http://a.test", "http://b.test"):
            assert c.get("/api/v1/health", headers={"Origin": origin}).headers["access-control-allow-origin"] == origin
        assert (
            "access-control-allow-origin" not in c.get("/api/v1/health", headers={"Origin": "http://evil.test"}).headers
        )


class FakeTranslator:
    """Stands in for the CTranslate2 model so the tests need no 140 MB download."""

    def __init__(self) -> None:
        self.calls = 0
        self.cache: dict = {}

    def available(self) -> bool:
        return True

    def translate_cached(self, key, text):
        if key in self.cache:
            return self.cache[key], True
        self.calls += 1
        self.cache[key] = f"EN[{text}]"
        return self.cache[key], False


def test_translate_endpoint_is_keyed_by_job_and_cached(client):
    fake = FakeTranslator()
    client.app.state.services.translator = fake
    first = client.post("/api/v1/translate", json={"job_id": "T-001", "field": "description"})
    assert first.status_code == 200
    body = first.json()
    assert body["text"].startswith("EN[Description of job 1") and body["cached"] is False
    assert body["source_lang"] == "vi" and body["target_lang"] == "en"
    again = client.post("/api/v1/translate", json={"job_id": "T-001", "field": "description"}).json()
    assert again["cached"] is True and fake.calls == 1
    assert client.get("/api/v1/health").json()["translation_available"] is True


def test_translate_rejects_free_text_unknown_jobs_and_missing_model(client):
    # Not an open translator: only a stored job id and a known field are accepted.
    assert client.post("/api/v1/translate", json={"text": "xin chào"}).status_code == 422
    assert client.post("/api/v1/translate", json={"job_id": "T-001", "field": "title"}).status_code == 422
    client.app.state.services.translator = FakeTranslator()
    missing = client.post("/api/v1/translate", json={"job_id": "NOPE", "field": "description"})
    assert missing.status_code == 404 and missing.json()["error"]["code"] == "NOT_FOUND"
    client.app.state.services.translator = None
    off = client.post("/api/v1/translate", json={"job_id": "T-001", "field": "description"})
    assert off.status_code == 503 and off.json()["error"]["code"] == "TRANSLATION_UNAVAILABLE"


def test_english_display_labels_cover_only_what_the_response_shows(client):
    from sortivra.ai.display_labels import DisplayLabels

    run = client.post("/api/v1/recommendations", json={"profile": PROFILE, "k": 3}).json()
    top = run["results"][0]
    assert set(run["labels_en"]) == {"titles", "skills"}
    services = client.app.state.services
    services.labels = DisplayLabels({top["title"]: "Translated title", "unrelated": "x"}, {"python": "Python!"})
    run = client.post("/api/v1/recommendations", json={"profile": PROFILE, "k": 3}).json()
    titles = run["labels_en"]["titles"]
    assert titles[top["title"]] == "Translated title" and "unrelated" not in titles
    assert run["labels_en"]["skills"] == {"python": "Python!"}
    detail = client.get(f"/api/v1/jobs/{top['job_id']}").json()
    assert detail["labels_en"]["titles"] == {top["title"]: "Translated title"}


def test_display_labels_missing_file_is_empty(tmp_path):
    from sortivra.ai.display_labels import DisplayLabels

    labels = DisplayLabels.from_file(tmp_path / "nope.json")
    assert labels.for_values(["a"], ["b"]) == {"titles": {}, "skills": {}}
    (tmp_path / "bad.json").write_text("{not json")
    assert DisplayLabels.from_file(tmp_path / "bad.json").titles == {}


def test_match_feedback_is_one_vote_per_shown_result(client):
    run = client.post("/api/v1/recommendations", json={"profile": PROFILE, "k": 3}).json()
    first, second = run["results"][0]["job_id"], run["results"][1]["job_id"]
    assert client.get("/api/v1/feedback/summary").json()["votes"] == 0
    vote = {"run_id": run["run_id"], "job_id": first, "useful": True}
    assert client.post("/api/v1/feedback", json=vote).json()["useful"] is True
    client.post("/api/v1/feedback", json={**vote, "useful": False})  # changing your mind replaces the vote
    client.post("/api/v1/feedback", json={"run_id": run["run_id"], "job_id": second, "useful": True})
    summary = client.get("/api/v1/feedback/summary").json()
    assert summary["votes"] == 2 and summary["useful"] == 1 and summary["useful_rate"] == 0.5
    assert summary["by_rank"]["top_3"] == {"votes": 2, "useful": 1, "useful_rate": 0.5}
    assert summary["by_rank"]["rank_11_plus"]["useful_rate"] is None
    # only results that were really shown in that run can be rated
    error_of(client.post("/api/v1/feedback", json={**vote, "job_id": "NOPE"}), 404, "NOT_FOUND")
    error_of(client.post("/api/v1/feedback", json={**vote, "run_id": "unknown"}), 404, "NOT_FOUND")
    error_of(client.post("/api/v1/feedback", json={"run_id": run["run_id"], "job_id": first}), 422, "VALIDATION_ERROR")


def test_jobs_can_load_from_a_separate_read_only_database(seeded, tmp_path, monkeypatch):
    """Deployment layout: the job catalogue comes from JOBS_DATABASE_URL; runs and votes go to a small database."""
    jobs_url, _ = seeded
    runs_url = f"sqlite:///{tmp_path / 'app.db'}"
    monkeypatch.setenv("JOBS_DATABASE_URL", jobs_url)
    with TestClient(create_app(Settings(), runs_url, background_load=False)) as split:
        assert split.get("/api/v1/health").json()["jobs_indexed"] == 30
        run = split.post("/api/v1/recommendations", json={"profile": PROFILE, "k": 3}).json()
        top = run["results"][0]["job_id"]
        assert split.get(f"/api/v1/jobs/{top}", params={"run_id": run["run_id"]}).json()["breakdown"]
        vote = {"run_id": run["run_id"], "job_id": top, "useful": True}
        assert split.post("/api/v1/feedback", json=vote).status_code == 200
    with create_engine(runs_url).connect() as connection:  # the run landed in the small database, not the catalogue
        assert connection.execute(text("select count(*) from recommendation_runs")).scalar() == 1
        assert connection.execute(text("select count(*) from jobs")).scalar() == 0
