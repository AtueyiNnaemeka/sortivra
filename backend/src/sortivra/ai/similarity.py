"""F10 semantic similarity: one matrix-vector product on L2-normalised vectors."""

import numpy as np


def normalise_rows(matrix: np.ndarray) -> np.ndarray:
    """L2-normalise rows once, in O(m*d) time and space, so cosine becomes a dot product."""
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    return np.divide(matrix, norms, out=np.zeros_like(matrix, dtype=np.float32), where=norms != 0)


def cosine_similarity(profile: tuple[float, ...], jobs: np.ndarray) -> np.ndarray:
    """Return dot products clipped to [0, 1] in O(m*d) time and O(m) space; ``jobs`` must be row-normalised."""
    if not len(profile) or jobs.size == 0:
        return np.zeros(len(jobs), dtype=np.float32)
    vector = np.asarray(profile, dtype=np.float32)
    norm = np.linalg.norm(vector)
    if norm == 0:
        return np.zeros(len(jobs), dtype=np.float32)
    return np.clip(jobs @ (vector / norm), 0.0, 1.0)
