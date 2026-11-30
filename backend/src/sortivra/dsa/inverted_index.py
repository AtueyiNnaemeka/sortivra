"""F4 skill-to-job posting lists and overlap-count retrieval."""


class InvertedIndex:
    def __init__(self) -> None:
        self._postings: dict[str, list[int]] = {}

    def add(self, ordinal: int, skills: frozenset[str]) -> None:
        """Append one ordinal per skill in O(s) time and O(s) extra space."""
        for skill in skills:
            self._postings.setdefault(skill, []).append(ordinal)

    def retrieve(self, skills: frozenset[str]) -> dict[int, int]:
        """Return ordinal overlap counts in O(sum(df)) time and O(m) space."""
        overlaps: dict[int, int] = {}
        for skill in skills:
            for ordinal in self._postings.get(skill, []):
                overlaps[ordinal] = overlaps.get(ordinal, 0) + 1
        return overlaps

    def postings_size(self, skill: str) -> int:
        """Return a posting-list length (document frequency) in O(1) time and space."""
        return len(self._postings.get(skill, ()))
