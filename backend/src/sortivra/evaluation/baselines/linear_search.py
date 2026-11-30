"""Benchmark-only baseline: linear scan retrieval (compared against the F4 inverted index)."""

from dataclasses import dataclass

from sortivra.domain.models import Job


@dataclass
class ScanStats:
    comparisons: int = 0
    records_examined: int = 0


def linear_scan_overlaps(jobs: list[Job], skills: frozenset[str], stats: ScanStats) -> dict[int, int]:
    """Return ordinal to overlap count by testing every job's skills in O(N*S) time and O(m) space."""
    overlaps: dict[int, int] = {}
    for ordinal, job in enumerate(jobs):
        stats.records_examined += 1
        count = 0
        for skill in skills:
            stats.comparisons += 1
            if skill in job.skills:
                count += 1
        if count:
            overlaps[ordinal] = count
    return overlaps
