from sortivra.application.orchestrator import MatchingOrchestrator, RuntimeIndexes
from sortivra.domain.levels import is_entry_level
from sortivra.domain.models import CandidateProfile, Filters, Job

W = {"skill": 0.45, "semantic": 0.2, "experience": 0.15, "role": 0.1, "location": 0.1}


def make(job_id, skills, **kw):
    return Job(job_id=job_id, title=kw.pop("title", "Data Engineer"), skills=frozenset(skills), **kw)


JOBS = [
    make("A", {"python", "sql", "airflow"}),  # missing airflow only -> airflow unlocks 1
    make("B", {"python", "airflow", "spark"}),
    make("C", {"sql", "airflow"}, experience_min=0.0),  # missing airflow only
    make("D", {"python", "docker"}, employment_type="thực tập"),  # missing docker only
    make("E", {"java"}, title="Java Intern"),  # not retrieved: shares no skill
]


def orchestrator():
    return MatchingOrchestrator(RuntimeIndexes.build(JOBS), W, "test")


def test_learn_next_ranks_missing_skills_by_demand_then_unlocks():
    out = orchestrator().recommend(CandidateProfile(frozenset({"python", "sql"})), 10, Filters())
    ranked = out["learn_next"]
    assert [r["skill"] for r in ranked] == ["airflow", "docker", "spark"]
    assert ranked[0] == {"skill": "airflow", "jobs": 3, "unlocks": 2, "pool_size": 4}
    assert ranked[1]["unlocks"] == 1 and ranked[2]["unlocks"] == 0
    assert "java" not in {r["skill"] for r in ranked}  # only jobs related to the profile count
    assert "learn" in out["timings_ms"]


def test_learn_next_respects_filters_and_limit():
    o = orchestrator()
    out = o.recommend(CandidateProfile(frozenset({"python", "sql"})), 10, Filters(entry_level=True))
    assert {r["job_id"] for r in out["results"]} == {"C", "D"}
    assert [r["skill"] for r in out["learn_next"]] == ["airflow", "docker"]
    pool = set(range(len(JOBS)))
    assert len(o.learn_next(CandidateProfile(frozenset({"python"})), pool, limit=1)) == 1


def test_entry_level_rules():
    assert is_entry_level(make("x", set(), experience_min=1.0))
    assert not is_entry_level(make("x", set(), experience_min=2.0))
    assert is_entry_level(make("x", set(), employment_type="toàn thời gian, thực tập"))
    assert is_entry_level(make("x", set(), title="Fresher Backend Developer"))
    assert is_entry_level(make("x", set(), title="Thực tập sinh Marketing"))
    assert not is_entry_level(make("x", set()))  # unknown experience is not "open to graduates"


def test_traits_and_vague_soft_skills_are_not_suggested():
    import json
    from pathlib import Path

    from sortivra.domain.skills import LearnableSkills

    config = json.loads((Path(__file__).resolve().parents[2] / "config" / "not_learnable.json").read_text())
    learnable = LearnableSkills.from_config(config)
    traits = ["trung thực", "cẩn thận", "chịu được áp lực công việc cao", "kỹ năng giao tiếp tốt", "Teamwork", "unk"]
    for trait in traits:
        assert not learnable(trait), trait
    hard = ["tiếng anh", "microsoft excel", "python", "autocad", "sáng tạo nội dung", "kỹ năng đàm phán", "sql"]
    for skill in hard:
        assert learnable(skill), skill
    jobs = [make("A", {"python", "trung thực"}), make("B", {"python", "sql", "trung thực"})]
    o = MatchingOrchestrator(RuntimeIndexes.build(jobs), W, "test", learnable=learnable)
    rows = o.recommend(CandidateProfile(frozenset({"python"})), 5, Filters())["learn_next"]
    assert [r["skill"] for r in rows] == ["sql"] and rows[0]["unlocks"] == 1  # a missing trait is not a skill gap
