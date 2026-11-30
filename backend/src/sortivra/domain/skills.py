"""Skill canonicalisation using the F2 alias hash map."""


class SkillNormaliser:
    """Maps spellings to one canonical, case-folded skill key (so "JS" and "javascript" agree)."""

    def __init__(self, aliases: dict[str, str]) -> None:
        self._aliases = {key.strip().casefold(): value.strip().casefold() for key, value in aliases.items()}

    @property
    def aliases(self) -> dict[str, str]:
        """Expose the alias map read-only by convention in O(1) time and space."""
        return self._aliases

    def normalise(self, value: str) -> str:
        """Return a canonical skill with expected O(1) hash-map lookup time and O(1) space."""
        cleaned = " ".join(value.split()).casefold()
        return self._aliases.get(cleaned, cleaned)

    def normalise_many(self, values: list[str] | tuple[str, ...] | set[str]) -> frozenset[str]:
        """Canonicalise and deduplicate skills in O(n) time and O(n) space."""
        return frozenset(self.normalise(value) for value in values if len(value.strip()) >= 2)
