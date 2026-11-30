"""Salary parsing that preserves unparseable source text. All amounts are VND."""

import re

MILLION = 1_000_000


def parse_salary(value: str | None) -> tuple[float | None, float | None, str | None]:
    """Parse common VND ranges in O(n) time and O(1) space; zero or negotiable means unknown."""
    if not value or "negotiable" in value.casefold() or "thỏa thuận" in value.casefold():
        return None, None, None
    scale = MILLION if re.search(r"\b(m|million|triệu)\b", value, re.IGNORECASE) else 1
    values = [float(n.replace(",", "")) * scale for n in re.findall(r"\d[\d,]*(?:\.\d+)?", value)]
    values = [number for number in values if number > 0]
    currency = "VND" if re.search(r"vnd|₫|đ|triệu", value, re.IGNORECASE) else None
    if len(values) >= 2:
        return values[0], values[1], currency
    if values:
        return values[0], values[0], currency
    return None, None, currency
