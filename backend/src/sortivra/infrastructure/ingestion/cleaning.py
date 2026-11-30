"""Cleaning of raw job records into the PRD section 7.4 canonical shape (PRD 7.5 rules)."""

import html
import re
import unicodedata
from typing import Any

from sortivra.domain.salary import parse_salary
from sortivra.domain.skills import SkillNormaliser

WORK_MODES = ("remote", "hybrid", "onsite")


def _text(raw: dict[str, Any], key: str) -> str | None:
    value = raw.get(key)
    if value is None:
        return None
    stripped = re.sub(
        r"[\x00-\x08\x0b-\x1f\x7f]", " ", re.sub(r"<[^>]+>", " ", unicodedata.normalize("NFC", str(value)))
    )
    return re.sub(r"\s+", " ", html.unescape(stripped)).strip() or None


def _number(value: object) -> float | None:
    try:
        return float(value) if value not in (None, "") else None  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return None


def clean_record(
    raw: dict[str, Any], normaliser: SkillNormaliser, dataset_version: str = "unknown"
) -> tuple[dict[str, Any] | None, str | None]:
    """Normalise one record in O(text + skills) time and O(text + skills) space; returns (record, reject_reason)."""
    job_id, title, description = (
        _text(raw, "job_id") or _text(raw, "id"),
        _text(raw, "title"),
        _text(raw, "description"),
    )
    raw_skills = raw.get("skills") or []
    if isinstance(raw_skills, str):
        raw_skills = re.split(r"[,;/|]", raw_skills)
    skills = sorted(normaliser.normalise_many([str(s) for s in raw_skills]))
    if not job_id or not title or not (description or skills):
        return None, "requires job_id, title, and description or skills"
    salary_text = _text(raw, "salary_text") or _text(raw, "salary")
    salary_min, salary_max = _number(raw.get("salary_min")), _number(raw.get("salary_max"))
    if not salary_min and not salary_max:
        salary_min, salary_max, _ = parse_salary(salary_text)
    work_mode = raw.get("work_mode")
    if work_mode not in WORK_MODES:
        corpus = " ".join(filter(None, (title, _text(raw, "location"), description))).casefold()
        work_mode = "remote" if "remote" in corpus else "hybrid" if "hybrid" in corpus else None
    return {
        "job_id": job_id,
        "source_id": _text(raw, "source_id") or job_id,
        "title": title,
        "company": _text(raw, "company"),
        "location": _text(raw, "location"),
        "salary_text": salary_text,
        "salary_min": salary_min or None,
        "salary_max": salary_max or None,
        "description": description,
        "requirements": _text(raw, "requirements"),
        "skills": skills,
        "category": _text(raw, "category"),
        "employment_type": _text(raw, "employment_type"),
        "work_mode": work_mode,
        "experience_min": _number(raw.get("experience_min")),
        "experience_max": _number(raw.get("experience_max")),
        "posted_date": _text(raw, "posted_date"),
        "dataset_version": str(raw.get("dataset_version") or dataset_version),
    }, None
