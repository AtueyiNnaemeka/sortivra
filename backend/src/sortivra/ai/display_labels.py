"""English display labels for Vietnamese titles and skill names (built offline by scripts/build_display_labels.py).

Display only: retrieval, filters and scoring keep using the original values. Missing file => no labels, and the
interface shows the original text, so the app still works on a fresh clone before the build step has run.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Iterable
from pathlib import Path

logger = logging.getLogger(__name__)


class DisplayLabels:
    def __init__(self, titles: dict[str, str] | None = None, skills: dict[str, str] | None = None) -> None:
        self.titles, self.skills = titles or {}, skills or {}

    @classmethod
    def from_file(cls, path: Path) -> DisplayLabels:
        """Load the label table in O(n) time and space; a missing or broken file yields an empty table."""
        if not path.exists():
            logger.info("no display labels at %s; run scripts/build_display_labels.py for English titles/skills", path)
            return cls()
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return cls(dict(data.get("titles") or {}), dict(data.get("skills") or {}))
        except (OSError, ValueError, AttributeError):
            logger.exception("could not read display labels at %s", path)
            return cls()

    def for_values(self, titles: Iterable[str], skills: Iterable[str]) -> dict[str, dict[str, str]]:
        """Only the labels a response needs: O(t + s) hash lookups, so payloads stay small."""
        return {
            "titles": {t: self.titles[t] for t in titles if t in self.titles},
            "skills": {s: self.skills[s] for s in skills if s in self.skills},
        }
