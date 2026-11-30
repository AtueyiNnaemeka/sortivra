"""Embedding adapter interface and the lazy Sentence-Transformers implementation."""

import hashlib
from importlib.util import find_spec
from typing import Protocol

from sortivra.domain.models import CandidateProfile, Job


class EmbeddingAdapter(Protocol):
    def encode(self, texts: list[str]) -> list[tuple[float, ...]]: ...


class SentenceTransformerAdapter:
    """Loads the model on first use so importing the backend never downloads weights."""

    def __init__(self, model_name: str) -> None:
        self.model_name = model_name
        self._model = None

    def encode(self, texts: list[str]) -> list[tuple[float, ...]]:
        """Embed a batch as L2-normalised vectors in O(n*d) output space."""
        if self._model is None:
            from sentence_transformers import SentenceTransformer

            self._model = SentenceTransformer(self.model_name)
        vectors = self._model.encode(texts, normalize_embeddings=True)
        return [tuple(float(value) for value in vector) for vector in vectors]


class FastEmbedAdapter:
    """ONNX runtime implementation of the same model: no PyTorch, so it installs on Intel Macs, Windows and Linux."""

    def __init__(self, model_name: str) -> None:
        self.model_name = model_name
        self._model = None

    def encode(self, texts: list[str]) -> list[tuple[float, ...]]:
        """Embed a batch in O(n*d) output space; the model downloads (~220 MB) on first use."""
        if self._model is None:
            from fastembed import TextEmbedding

            self._model = TextEmbedding(model_name=f"sentence-transformers/{self.model_name}")
        return [tuple(float(value) for value in vector) for vector in self._model.embed(texts)]


def create_adapter(model_name: str) -> EmbeddingAdapter | None:
    """Pick the first installed backend (fastembed, then sentence-transformers); None when neither exists."""
    if find_spec("fastembed") is not None:
        return FastEmbedAdapter(model_name)
    if find_spec("sentence_transformers") is not None:
        return SentenceTransformerAdapter(model_name)
    return None


def embedding_text(job: Job) -> str:
    """Build the text embedded for a job in O(text) time."""
    return ". ".join(part for part in (job.title, ", ".join(sorted(job.skills)), (job.description or "")[:200]) if part)


def profile_text(profile: CandidateProfile) -> str:
    """Build the text embedded for a candidate in O(s) time."""
    return ". ".join(
        part for part in (", ".join(profile.target_roles), ", ".join(sorted(profile.skills)), profile.summary) if part
    )


def text_fingerprint(text: str) -> str:
    """Hash embedded text so unchanged jobs are never re-embedded; O(text) time."""
    return hashlib.sha256(text.encode()).hexdigest()
