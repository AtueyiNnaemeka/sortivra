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


class LearnableSkills:
    """Decides whether a skill string is something a candidate can learn (tool, language, method) or a trait.

    Rules come from config/not_learnable.json: substring markers plus exact phrases. Results are memoised per skill,
    so each distinct skill costs O(markers * len) once and O(1) after that.
    """

    def __init__(self, markers: tuple[str, ...] = (), exact: frozenset[str] = frozenset()) -> None:
        self.markers = tuple(m.casefold() for m in markers)
        self.exact = frozenset(e.casefold() for e in exact)
        self._memo: dict[str, bool] = {}

    @classmethod
    def from_config(cls, config: dict) -> "LearnableSkills":
        return cls(tuple(config.get("markers", ())), frozenset(config.get("exact", ())))

    def __call__(self, skill: str) -> bool:
        known = self._memo.get(skill)
        if known is None:
            key = skill.casefold().strip()
            known = key not in self.exact and not any(marker in key for marker in self.markers)
            self._memo[skill] = known
        return known
