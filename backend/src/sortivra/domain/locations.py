"""Location clean-up for the city facet: one canonical spelling per city.

The scraped `location` field mixes formats: "hà nội, Việt Nam", Python-list leftovers ("['hà nội', 'hồ chí minh']"),
spelling variants ("tp.hcm", "thành phố hồ chí minh"), district-city pairs ("thủ đức - tp hcm") and multi-city strings
("hà nội/hồ chí minh"). Only the filter facet uses this; scoring still reads the raw text, so ranking is unaffected.
"""

import re
import unicodedata

COUNTRY = frozenset({"việt nam", "vietnam", "viet nam", "vn"})
ALIASES = {
    "hcm": "hồ chí minh",
    "tphcm": "hồ chí minh",
    "tp hcm": "hồ chí minh",
    "tp.hcm": "hồ chí minh",
    "tp. hcm": "hồ chí minh",
    "sài gòn": "hồ chí minh",
    "saigon": "hồ chí minh",
    "ho chi minh": "hồ chí minh",
    "hồ chí minh city": "hồ chí minh",
    "hn": "hà nội",
    "ha noi": "hà nội",
    "hanoi": "hà nội",
    "da nang": "đà nẵng",
    "danang": "đà nẵng",
}
# old-style tone placement on "oa/oe/uy" (hoà, thanh hoá, thuỷ) -> the modern style used by most of the dataset
_TONE = {
    "oà": "òa",
    "oá": "óa",
    "oả": "ỏa",
    "oã": "õa",
    "oạ": "ọa",
    "oè": "òe",
    "oé": "óe",
    "oẻ": "ỏe",
    "oẽ": "õe",
    "oẹ": "ọe",
    "uỳ": "ùy",
    "uý": "úy",
    "uỷ": "ủy",
    "uỹ": "ũy",
    "uỵ": "ụy",
}
_PREFIX = re.compile(r"^(?:tp\.?|thành phố|tỉnh)\s+")
_SPLIT = re.compile(r"[,;/&|]|\s+và\s+")
_JUNK = re.compile(r"[\[\]'\"()“”]")
_NOT_A_PLACE = re.compile(r"^(?:kcn|khu|lô|số|đường|ngõ|tòa|toà)\b")
_DISTRICT = re.compile(r"quận \d{1,2}")


def canonical_city(raw: str) -> str | None:
    """Return the canonical city for one location fragment, or None if it is not a place. O(len(raw))."""
    text = unicodedata.normalize("NFC", _JUNK.sub(" ", raw)).casefold()
    text = text.split(":")[0]  # "bắc ninh: lô 5" -> "bắc ninh"
    if " - " in text:  # "thủ đức - tp hcm": the city is the last part
        text = text.rsplit(" - ", 1)[1]
    text = " ".join(text.split()).strip(" .-")
    for old, new in _TONE.items():
        text = text.replace(old, new)
    text = ALIASES.get(text, text)
    text = _PREFIX.sub("", text)
    text = ALIASES.get(text, text)
    if not text or text in COUNTRY or len(text) > 30 or _NOT_A_PLACE.search(text):
        return None
    if any(ch.isdigit() for ch in text) and not _DISTRICT.fullmatch(text):  # street numbers, "176/3": not a place
        return None
    return text


def cities_of(location: str | None) -> list[str]:
    """Split a raw location into distinct canonical cities, in first-seen order. O(len(location))."""
    seen: dict[str, None] = {}
    for part in _SPLIT.split(location or ""):
        city = canonical_city(part)
        if city:
            seen.setdefault(city, None)
    return list(seen)
