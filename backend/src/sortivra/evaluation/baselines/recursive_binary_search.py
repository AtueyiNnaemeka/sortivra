"""Benchmark-only baseline: recursive lower bound (compared against iterative F7)."""

from sortivra.dsa.binary_search import SearchStats


def recursive_lower_bound(
    keys: list[str], query: str, stats: SearchStats | None = None, low: int = 0, high: int | None = None
) -> int:
    """Find the first key not less than query in O(log n) time and O(log n) stack space."""
    high = len(keys) if high is None else high
    if low >= high:
        return low
    mid = (low + high) // 2
    if stats is not None:
        stats.comparisons += 1
    if keys[mid] < query.casefold():
        return recursive_lower_bound(keys, query, stats, mid + 1, high)
    return recursive_lower_bound(keys, query, stats, low, mid)
