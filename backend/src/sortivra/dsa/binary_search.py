"""F7 iterative lower-bound prefix search over a sorted array of case-folded keys."""

from dataclasses import dataclass


@dataclass
class SearchStats:
    """Optional comparison counter used by the benchmark module."""

    comparisons: int = 0


def lower_bound(keys: list[str], query: str, stats: SearchStats | None = None) -> int:
    """Find the first key not less than query in O(log n) time and O(1) space.

    ``keys`` must be sorted and already case-folded; ``query`` is case-folded here.
    """
    low, high = 0, len(keys)
    target = query.casefold()
    while low < high:
        mid = (low + high) // 2
        if stats is not None:
            stats.comparisons += 1
        if keys[mid] < target:
            low = mid + 1
        else:
            high = mid
    return low


def prefix_suggest(keys: list[str], query: str, limit: int = 8) -> list[int]:
    """Return indexes of up to ``limit`` prefix matches in O(log n + r) time and O(r) space."""
    prefix = query.strip().casefold()
    if len(prefix) < 2:
        return []
    found: list[int] = []
    index = lower_bound(keys, prefix)
    while index < len(keys) and keys[index].startswith(prefix) and len(found) < limit:
        found.append(index)
        index += 1
    return found
