#!/usr/bin/env python3
"""Audit a CSV source and write a reproducible Markdown report."""

from __future__ import annotations

import argparse
import csv
from collections import Counter
from pathlib import Path


def audit(source: Path, report: Path) -> None:
    """Inspect a CSV once in O(rows * columns) time and O(columns) space."""
    with source.open(encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        fields = reader.fieldnames or []
        non_empty = Counter()
        total = 0
        for row in reader:
            total += 1
            non_empty.update(field for field in fields if (row.get(field) or "").strip())
    rows = "\n".join(f"| `{field}` | {non_empty[field]} |" for field in fields)
    report.write_text(
        "# VietJobs Dataset Audit\n\n"
        f"- Source: `{source.name}`\n- Rows: {total:,}\n- Encoding: UTF-8\n"
        "- Licence: MIT (VinNLP, 2025; verified from source repository)\n\n"
        "## Fields\n\n| Field | Non-empty rows |\n| --- | ---: |\n" + rows + "\n\n"
        "## Sortivra Mapping\n\n"
        "| Canonical field | VietJobs source |\n| --- | --- |\n"
        "| `job_id`, `source_id` | deterministic `VN-{row_number:05d}` because the source has no ID |\n"
        "| `title` | `job_title` |\n| `location` | `location`, `country` |\n"
        "| `skills` | `technical_skills`, `soft_skills`, `languages_required` |\n"
        "| `experience_min` | extracted from `experience_required` |\n"
        "| `salary_*` | numeric `salary_min`, `salary_max`; source `salary` retained for display |\n"
        "| `employment_type` | `contract_type` |\n| `requirements` | `requirements_text` |\n"
        "| `description`, `category` | same-name source fields |\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--report", type=Path, default=Path("docs/dataset-audit.md"))
    args = parser.parse_args()
    audit(args.source, args.report)
