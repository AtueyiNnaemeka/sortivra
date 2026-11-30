"""F9 categorical facet indexes backed by hash maps of hash sets."""


class FacetIndex:
    def __init__(self) -> None:
        self._facets: dict[str, dict[str, set[int]]] = {}

    def add(self, facet: str, value: str | None, ordinal: int) -> None:
        """Index one categorical value in expected O(1) time and O(1) space."""
        if value:
            self._facets.setdefault(facet, {}).setdefault(value.casefold(), set()).add(ordinal)

    def match(self, facet: str, values: frozenset[str]) -> set[int]:
        """Union matching facet sets in O(sum(matches)) time and O(r) space."""
        matches: set[int] = set()
        lookup = self._facets.get(facet, {})
        for value in values:
            matches.update(lookup.get(value.casefold(), set()))
        return matches

    def counts(self, facet: str) -> list[tuple[str, int]]:
        """Return (value, job count) pairs, most frequent first, in O(n log n) time and O(n) space."""
        lookup = self._facets.get(facet, {})
        return sorted(
            ((value, len(ordinals)) for value, ordinals in lookup.items()), key=lambda item: (-item[1], item[0])
        )
