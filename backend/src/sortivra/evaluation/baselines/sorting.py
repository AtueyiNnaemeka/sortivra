"""Benchmark-only full-sort baselines. Each sorts ascending and counts key comparisons.

They are compared against the F5 bounded heap and are never imported by production code.
"""

from collections.abc import Callable
from dataclasses import dataclass

Item = tuple[tuple[float, ...], object]


@dataclass
class SortStats:
    comparisons: int = 0


def _less(left: Item, right: Item, stats: SortStats) -> bool:
    stats.comparisons += 1
    return left[0] < right[0]


def bubble_sort(items: list[Item], stats: SortStats) -> list[Item]:
    """O(n^2) time, O(1) extra space."""
    data = list(items)
    for end in range(len(data) - 1, 0, -1):
        swapped = False
        for i in range(end):
            if _less(data[i + 1], data[i], stats):
                data[i], data[i + 1] = data[i + 1], data[i]
                swapped = True
        if not swapped:
            break
    return data


def insertion_sort(items: list[Item], stats: SortStats) -> list[Item]:
    """O(n^2) worst, O(n) best time; O(1) extra space."""
    data = list(items)
    for i in range(1, len(data)):
        current, j = data[i], i - 1
        while j >= 0 and _less(current, data[j], stats):
            data[j + 1] = data[j]
            j -= 1
        data[j + 1] = current
    return data


def merge_sort(items: list[Item], stats: SortStats) -> list[Item]:
    """O(n log n) time, O(n) extra space."""
    if len(items) <= 1:
        return list(items)
    mid = len(items) // 2
    left, right = merge_sort(items[:mid], stats), merge_sort(items[mid:], stats)
    merged: list[Item] = []
    i = j = 0
    while i < len(left) and j < len(right):
        if _less(right[j], left[i], stats):
            merged.append(right[j])
            j += 1
        else:
            merged.append(left[i])
            i += 1
    merged.extend(left[i:])
    merged.extend(right[j:])
    return merged


def quick_sort(items: list[Item], stats: SortStats) -> list[Item]:
    """O(n log n) average, O(n^2) worst time; explicit stack avoids Python recursion limits."""
    data = list(items)
    stack = [(0, len(data) - 1)]
    while stack:
        low, high = stack.pop()
        if low >= high:
            continue
        mid = (low + high) // 2
        data[mid], data[high] = data[high], data[mid]  # middle pivot
        pivot, boundary = data[high], low
        for i in range(low, high):
            if _less(data[i], pivot, stats):
                data[i], data[boundary] = data[boundary], data[i]
                boundary += 1
        data[boundary], data[high] = data[high], data[boundary]
        stack.append((low, boundary - 1))
        stack.append((boundary + 1, high))
    return data


def heap_sort(items: list[Item], stats: SortStats) -> list[Item]:
    """O(n log n) time, O(1) extra space (in-place max-heap)."""
    data = list(items)

    def sift(root: int, size: int) -> None:
        while (child := 2 * root + 1) < size:
            if child + 1 < size and _less(data[child], data[child + 1], stats):
                child += 1
            if not _less(data[root], data[child], stats):
                return
            data[root], data[child] = data[child], data[root]
            root = child

    for start in range(len(data) // 2 - 1, -1, -1):
        sift(start, len(data))
    for end in range(len(data) - 1, 0, -1):
        data[0], data[end] = data[end], data[0]
        sift(0, end)
    return data


SORTS: dict[str, Callable[[list[Item], SortStats], list[Item]]] = {
    "bubble_sort": bubble_sort,
    "insertion_sort": insertion_sort,
    "merge_sort": merge_sort,
    "quick_sort": quick_sort,
    "heap_sort": heap_sort,
}
QUADRATIC = frozenset({"bubble_sort", "insertion_sort"})
