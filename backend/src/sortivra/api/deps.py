"""Application settings and per-IP request limiting."""

from collections import defaultdict, deque
from dataclasses import dataclass
from os import getenv
from time import monotonic

from fastapi import Request
from sortivra.api.errors import ApiError


@dataclass(frozen=True)
class Settings:
    frontend_origin: str = "http://localhost:5173"
    admin_token: str = ""
    embedding_model: str = "paraphrase-multilingual-MiniLM-L12-v2"
    semantic_enabled: bool = True
    rate_limit_per_minute: int = 60
    translation_enabled: bool = True
    translation_model_dir: str = "data/models/opus-mt-vi-en-ct2"

    @classmethod
    def from_env(cls) -> "Settings":
        """Read environment variables (Appendix B) in O(1) time and space."""
        return cls(
            frontend_origin=getenv("FRONTEND_ORIGIN", cls.frontend_origin),
            admin_token=getenv("ADMIN_TOKEN", ""),
            embedding_model=getenv("EMBEDDING_MODEL", cls.embedding_model),
            semantic_enabled=getenv("SEMANTIC_ENABLED", "true").casefold() == "true",
            rate_limit_per_minute=int(getenv("RATE_LIMIT_PER_MIN", "60")),
            translation_enabled=getenv("TRANSLATION_ENABLED", "true").casefold() == "true",
            translation_model_dir=getenv("TRANSLATION_MODEL_DIR", cls.translation_model_dir),
        )


class RateLimiter:
    def __init__(self, limit: int) -> None:
        self.limit = limit
        self._requests: dict[str, deque[float]] = defaultdict(deque)

    def check(self, request: Request) -> None:
        """Apply a sliding 60-second window in O(1) amortised time and O(r) space."""
        address = request.client.host if request.client else "unknown"
        now, history = monotonic(), self._requests[address]
        while history and now - history[0] >= 60:
            history.popleft()
        if len(history) >= self.limit:
            raise ApiError(429, "RATE_LIMITED", "Too many requests; please wait a minute and try again")
        history.append(now)
