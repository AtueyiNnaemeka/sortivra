"""F11 SHA-256 content-fingerprint deduplication."""

import hashlib


def content_fingerprint(title: str, company: str | None, description: str | None) -> str:
    """Hash normalised title, company and description in O(text) time and O(1) space."""
    text = "\x1f".join(
        (title.strip().casefold(), (company or "").strip().casefold(), (description or "").strip().casefold())
    )
    return hashlib.sha256(text.encode()).hexdigest()


class ContentDeduplicator:
    def __init__(self, known: set[str] | None = None) -> None:
        self._fingerprints: set[str] = set(known or ())

    def is_duplicate(self, title: str, company: str | None, description: str | None) -> bool:
        """Check and register a fingerprint in expected O(1) time and O(1) space."""
        fingerprint = content_fingerprint(title, company, description)
        if fingerprint in self._fingerprints:
            return True
        self._fingerprints.add(fingerprint)
        return False
