"""F5/F6 handwritten bounded min-heap for Top-K ranking."""

from typing import Generic, TypeVar

T = TypeVar("T")


class TopKHeap(Generic[T]):
    def __init__(self, capacity: int) -> None:
        if capacity < 1:
            raise ValueError("capacity must be positive")
        self.capacity = capacity
        self._items: list[tuple[tuple[float, ...], T]] = []
        self.comparisons = 0  # key comparisons, read by the benchmark module

    def offer(self, key: tuple[float, ...], value: T) -> None:
        """Keep the best K values in O(log K) time and O(K) total space."""
        item = (key, value)
        if len(self._items) < self.capacity:
            self._items.append(item)
            self._sift_up(len(self._items) - 1)
        elif self._greater(key, self._items[0][0]):
            self._items[0] = item
            self._sift_down(0)

    def extract_descending(self) -> list[T]:
        """Pop and reverse K heap entries in O(K log K) time and O(K) space."""
        ascending: list[T] = []
        while self._items:
            ascending.append(self._pop_min()[1])
        ascending.reverse()
        return ascending

    def _greater(self, left: tuple[float, ...], right: tuple[float, ...]) -> bool:
        self.comparisons += 1
        return left > right

    def _pop_min(self) -> tuple[tuple[float, ...], T]:
        minimum = self._items[0]
        final = self._items.pop()
        if self._items:
            self._items[0] = final
            self._sift_down(0)
        return minimum

    def _sift_up(self, child: int) -> None:
        while child:
            parent = (child - 1) // 2
            if not self._greater(self._items[parent][0], self._items[child][0]):
                return
            self._items[parent], self._items[child] = self._items[child], self._items[parent]
            child = parent

    def _sift_down(self, parent: int) -> None:
        size = len(self._items)
        while True:
            left, right, smallest = 2 * parent + 1, 2 * parent + 2, parent
            if left < size and self._greater(self._items[smallest][0], self._items[left][0]):
                smallest = left
            if right < size and self._greater(self._items[smallest][0], self._items[right][0]):
                smallest = right
            if smallest == parent:
                return
            self._items[parent], self._items[smallest] = self._items[smallest], self._items[parent]
            parent = smallest
