#!/usr/bin/env python3
"""Transform raw VietJobs data into canonical JSONL for database ingestion."""

from __future__ import annotations

import argparse
import ast
import csv
import json
import random
import re
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]
import sys

sys.path.insert(0, str(PROJECT_ROOT / "backend" / "src"))

from sortivra.domain.salary import parse_salary
from sortivra.domain.skills import SkillNormaliser
from sortivra.infrastructure.ingestion.dedupe import ContentDeduplicator


def list_value(value: str | None) -> list[str]:
    """Parse source list literals safely in O(n) time and O(n) space."""
    if not value or not value.strip():
        return []
    try:
        parsed = ast.literal_eval(value)
        return [str(item) for item in parsed] if isinstance(parsed, list) else [str(parsed)]
    except (SyntaxError, ValueError):
        return [part.strip() for part in re.split(r"[,;/|]", value) if part.strip()]


def number(value: str | None) -> float | None:
    """Parse one nullable numeric source value in O(n) time and O(1) space."""
    try:
        return float(value) if value not in (None, "", "None", "nan") else None
    except ValueError:
        return None


def build_record(row: dict[str, str], row_number: int, normaliser: SkillNormaliser) -> dict[str, Any] | None:
    """Map one audited VietJobs row to the canonical model in O(text + skills) time."""
    title, description = row["job_title"].strip(), row["description"].strip()
    raw_skills = (
        list_value(row.get("technical_skills"))
        + list_value(row.get("soft_skills"))
        + list_value(row.get("languages_required"))
    )
    skills = sorted(normaliser.normalise_many(raw_skills))
    if not title or not (description or skills):
        return None
    # The source reports salary_min/max in millions of VND and uses 0 for "not stated"; Sortivra stores VND.
    salary_min, salary_max = (number(row.get(key)) for key in ("salary_min", "salary_max"))
    salary_min, salary_max = (value * 1_000_000 if value else None for value in (salary_min, salary_max))
    if salary_min is None and salary_max is None:
        salary_min, salary_max, _ = parse_salary(row.get("salary"))
    salary_text = row.get("salary") or None
    if salary_min is None and salary_max is None:
        salary_text = None  # "0.0 triệu" means unknown, shown as "Not stated"
    experience_text = row.get("experience_required") or ""
    match = re.search(r"(\d+(?:\.\d+)?)", experience_text)
    location = ", ".join(part for part in (row.get("location", "").strip(), row.get("country", "").strip()) if part)
    corpus = " ".join((title, location, description)).casefold()
    return {
        "job_id": f"VN-{row_number:05d}",
        "source_id": f"VN-{row_number:05d}",
        "title": title,
        "company": None,
        "location": location or None,
        "salary_text": salary_text,
        "salary_min": salary_min,
        "salary_max": salary_max,
        "description": description,
        "requirements": row.get("requirements_text") or None,
        "skills": skills,
        "category": row.get("category") or None,
        "employment_type": row.get("contract_type") or None,
        "work_mode": "remote" if "remote" in corpus else "hybrid" if "hybrid" in corpus else None,
        "experience_min": float(match.group(1)) if match else None,
        "experience_max": None,
        "dataset_version": "vietjobs-2026-11",
    }


def convert(source: Path, output: Path, aliases: Path, limit: int | None = None) -> tuple[int, int]:
    """Convert source rows in O(n) time and O(1) working space, streaming JSONL output."""
    normaliser = SkillNormaliser(json.loads(aliases.read_text()))
    dedupe, loaded, rejected = ContentDeduplicator(), 0, 0
    output.parent.mkdir(parents=True, exist_ok=True)
    with source.open(encoding="utf-8", newline="") as source_file, output.open("w", encoding="utf-8") as output_file:
        for row_number, row in enumerate(csv.DictReader(source_file), 1):
            record = build_record(row, row_number, normaliser)
            if record is None or dedupe.is_duplicate(record["title"], record["company"], record["description"]):
                rejected += 1
                continue
            output_file.write(json.dumps(record, ensure_ascii=False) + "\n")
            loaded += 1
            if limit and loaded >= limit:
                break
    return loaded, rejected


TECH_TITLE = re.compile(
    r"\b(ai|ml|data|software|developer|devops|backend|back-end|frontend|front-end|fullstack|full-stack|"
    r"machine learning|python|java|react|node|qa|tester|cloud|cyber|security engineer|kỹ sư phần mềm|lập trình|"
    r"dữ liệu|trí tuệ nhân tạo)\b",
    re.IGNORECASE,
)


def create_stratified_sample(source: Path, output: Path, size: int = 5_000, seed: int = 42, tech_cap: int = 800) -> int:
    """Write a fixed-seed sample in O(n) time and O(n) space.

    Tech jobs (AI, data, software, DevOps...) are kept first, up to ``tech_cap``, so the demo always has
    roles a reviewer is likely to try. The rest is category-stratified.
    """
    by_category: dict[str, list[str]] = {}
    tech: list[str] = []
    with source.open(encoding="utf-8") as handle:
        for line in handle:
            record = json.loads(line)
            if TECH_TITLE.search(record.get("title") or ""):
                tech.append(line)
            else:
                by_category.setdefault(record.get("category") or "Uncategorised", []).append(line)
    randomiser = random.Random(seed)
    randomiser.shuffle(tech)
    selected: list[str] = tech[:tech_cap]
    size -= len(selected)
    total = sum(len(records) for records in by_category.values())
    remainders: list[tuple[float, str]] = []
    for category, records in by_category.items():
        randomiser.shuffle(records)
        exact = size * len(records) / total
        count = min(len(records), int(exact))
        selected.extend(records[:count])
        by_category[category] = records[count:]
        remainders.append((exact - count, category))
    for _, category in sorted(remainders, reverse=True):
        if len(selected) == size + min(len(tech), tech_cap):
            break
        if by_category[category]:
            selected.append(by_category[category].pop())
    randomiser.shuffle(selected)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("".join(selected), encoding="utf-8")
    return len(selected)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path, default=PROJECT_ROOT / "data" / "processed" / "vietjobs.jsonl")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--sample-dev", action="store_true")
    args = parser.parse_args()
    if args.sample_dev:
        print(
            "sampled=%s" % create_stratified_sample(args.source, PROJECT_ROOT / "data" / "sample" / "sample_dev.jsonl")
        )
    else:
        print(
            "loaded=%s rejected=%s"
            % convert(args.source, args.output, PROJECT_ROOT / "backend" / "config" / "skill_aliases.json", args.limit)
        )
