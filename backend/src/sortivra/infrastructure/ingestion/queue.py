"""F12 FIFO ingestion queue."""

from collections import deque
from typing import Generic, TypeVar

T = TypeVar("T")


class IngestionQueue(Generic[T]):
    def __init__(self) -> None:
        self._tasks: deque[T] = deque()

    def enqueue(self, task: T) -> None:
        """Append a task in O(1) time and O(1) space."""
        self._tasks.append(task)

    def dequeue(self) -> T | None:
        """Remove the oldest task in O(1) time and O(1) space."""
        return self._tasks.popleft() if self._tasks else None
