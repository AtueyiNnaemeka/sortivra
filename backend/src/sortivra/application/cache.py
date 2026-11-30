"""F13 profile embedding cache."""


class ProfileEmbeddingCache:
    def __init__(self) -> None:
        self._vectors: dict[tuple[str, int], tuple[float, ...]] = {}

    def get(self, candidate_id: str, version: int) -> tuple[float, ...] | None:
        """Read an embedding in expected O(1) time and O(1) space."""
        return self._vectors.get((candidate_id, version))

    def put(self, candidate_id: str, version: int, vector: tuple[float, ...]) -> None:
        """Store an embedding in expected O(1) time and O(1) space."""
        self._vectors[(candidate_id, version)] = vector
