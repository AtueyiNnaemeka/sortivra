import json
from pathlib import Path

import pytest
from sortivra.application.scoring import effective_weights, features_for, score, tokens
from sortivra.domain.models import CandidateProfile, Job

W = json.loads((Path(__file__).resolve().parents[2] / "config" / "scoring_v1.json").read_text())["weights"]


def run(profile, job, overlap=None, semantic=None):
    overlap = len(profile.skills & job.skills) if overlap is None else overlap
    return score(features_for(profile), job, overlap, tokens(job.title), semantic, W)


def job(**kw):
    return Job(job_id="j", title=kw.pop("title", "Data Engineer"), skills=frozenset(kw.pop("skills", {"a", "b"})), **kw)


def test_weights_sum_to_one():
    assert sum(W.values()) == pytest.approx(1.0)


def test_skill_component_and_semantic_weight_moves_to_skill_when_disabled():
    s = run(CandidateProfile(frozenset({"a"})), job())
    assert s.skill == 0.5
    # semantic disabled: 0.20 moves to S, so S weight is 0.65
    assert s.total == pytest.approx(0.65 * 0.5 + 0.15 * 0.5 + 0.10 * 0.5 + 0.10 * 0.5)


def test_semantic_enabled_uses_its_weight_and_clips():
    p = CandidateProfile(frozenset({"a", "b"}))
    assert run(p, job(), semantic=0.5).total == pytest.approx(0.45 + 0.20 * 0.5 + 0.075 + 0.05 + 0.05)
    assert run(p, job(), semantic=-0.3).semantic == 0.0
    assert run(p, job(), semantic=1.7).semantic == 1.0


def test_job_without_skills_moves_skill_weight_to_semantic():
    assert effective_weights(W, True, True)["semantic"] == pytest.approx(0.65)
    s = run(CandidateProfile(frozenset({"a"})), job(skills=set()), semantic=1.0)
    assert s.skills_missing and s.skill == 0.0
    assert s.total == pytest.approx(0.65 + 0.15 * 0.5 + 0.05 + 0.05)


@pytest.mark.parametrize(
    "required,years,expected", [(None, 3, 0.5), (0, 0, 1.0), (4, 2, 0.5), (2, 5, 1.0), (4, None, 0.5)]
)
def test_experience_fit(required, years, expected):
    assert run(CandidateProfile(frozenset({"a"}), years), job(experience_min=required)).experience == expected


def test_role_is_best_jaccard_and_neutral_without_roles():
    p = CandidateProfile(frozenset({"a"}), target_roles=("Data Engineer", "Chef"))
    assert run(p, job(title="Data Engineer")).role == 1.0
    assert run(
        CandidateProfile(frozenset({"a"}), target_roles=("Data Analyst",)), job(title="Data Engineer")
    ).role == pytest.approx(1 / 3)
    assert run(CandidateProfile(frozenset({"a"})), job()).role == 0.5


def test_location_and_work_mode_mean():
    base = dict(skills=frozenset({"a"}))
    assert run(CandidateProfile(**base), job(location="Hanoi")).location == 0.5  # no preference
    p = CandidateProfile(**base, preferred_locations=("hanoi",), preferred_work_modes=("remote",))
    assert run(p, job(location="Hà Nội, Hanoi", work_mode="remote")).location == 1.0
    assert run(p, job(location="Hanoi", work_mode="onsite")).location == 0.5
    assert run(p, job(location="Hue", work_mode="onsite")).location == 0.0
    assert run(p, job(location=None, work_mode=None)).location == 0.5  # unknown -> neutral


def test_location_uses_canonical_cities():
    base = dict(skills=frozenset({"a"}))
    hcm = CandidateProfile(**base, preferred_locations=("Hồ Chí Minh",))
    assert run(hcm, job(location="TP.HCM")).location == 1.0  # spelling variant
    assert run(hcm, job(location="Quận 7")).location == 1.0  # district of the chosen city
    assert run(hcm, job(location="Hà Nội")).location == 0.0
    hanoi = CandidateProfile(**base, preferred_locations=("hà nội",))
    assert run(hanoi, job(location="Hà Đông, Việt Nam")).location == 1.0
    assert run(hanoi, job(location="Hồ Chí Minh")).location == 0.0


def test_scores_stay_in_unit_interval():
    s = run(
        CandidateProfile(frozenset({"a", "b"}), 99, ("Data Engineer",), ("x",), ("remote",)),
        job(experience_min=1),
        semantic=1.0,
    )
    for value in (s.skill, s.semantic, s.experience, s.role, s.location, s.total):
        assert 0.0 <= value <= 1.0
