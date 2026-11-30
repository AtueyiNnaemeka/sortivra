"""F8 handwritten AVL tree for numeric range filtering."""

from dataclasses import dataclass
from typing import Generic, TypeVar

T = TypeVar("T")


@dataclass
class _Node(Generic[T]):
    key: tuple[float, int]
    value: T
    left: "_Node[T] | None" = None
    right: "_Node[T] | None" = None
    height: int = 1


class AVLTree(Generic[T]):
    def __init__(self) -> None:
        self._root: _Node[T] | None = None

    @property
    def height(self) -> int:
        """Return root height in O(1) time and O(1) space."""
        return self._height(self._root)

    def insert(self, key: tuple[float, int], value: T) -> None:
        """Insert a key in O(log n) time and O(log n) call-stack space."""
        self._root = self._insert(self._root, key, value)

    def range(self, minimum: float | None, maximum: float | None) -> set[T]:
        """Return values in an inclusive range in O(log n + r) time and O(r) space."""
        result: set[T] = set()
        self._range(self._root, minimum, maximum, result)
        return result

    def _insert(self, node: _Node[T] | None, key: tuple[float, int], value: T) -> _Node[T]:
        if node is None:
            return _Node(key, value)
        if key < node.key:
            node.left = self._insert(node.left, key, value)
        elif key > node.key:
            node.right = self._insert(node.right, key, value)
        else:
            node.value = value
            return node
        node.height = 1 + max(self._height(node.left), self._height(node.right))
        balance = self._balance(node)
        if balance > 1 and key < node.left.key:  # type: ignore[union-attr]
            return self._rotate_right(node)
        if balance < -1 and key > node.right.key:  # type: ignore[union-attr]
            return self._rotate_left(node)
        if balance > 1 and key > node.left.key:  # type: ignore[union-attr]
            node.left = self._rotate_left(node.left)  # type: ignore[arg-type]
            return self._rotate_right(node)
        if balance < -1 and key < node.right.key:  # type: ignore[union-attr]
            node.right = self._rotate_right(node.right)  # type: ignore[arg-type]
            return self._rotate_left(node)
        return node

    def _range(self, node: _Node[T] | None, minimum: float | None, maximum: float | None, result: set[T]) -> None:
        if node is None:
            return
        value = node.key[0]
        if minimum is None or value >= minimum:
            self._range(node.left, minimum, maximum, result)
        if (minimum is None or value >= minimum) and (maximum is None or value <= maximum):
            result.add(node.value)
        if maximum is None or value <= maximum:
            self._range(node.right, minimum, maximum, result)

    @staticmethod
    def _height(node: _Node[T] | None) -> int:
        return node.height if node else 0

    def _balance(self, node: _Node[T]) -> int:
        return self._height(node.left) - self._height(node.right)

    def _rotate_left(self, root: _Node[T]) -> _Node[T]:
        pivot = root.right
        assert pivot is not None
        root.right, pivot.left = pivot.left, root
        root.height = 1 + max(self._height(root.left), self._height(root.right))
        pivot.height = 1 + max(self._height(pivot.left), self._height(pivot.right))
        return pivot

    def _rotate_right(self, root: _Node[T]) -> _Node[T]:
        pivot = root.left
        assert pivot is not None
        root.left, pivot.right = pivot.right, root
        root.height = 1 + max(self._height(root.left), self._height(root.right))
        pivot.height = 1 + max(self._height(pivot.left), self._height(pivot.right))
        return pivot
