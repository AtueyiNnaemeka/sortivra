"""CV text extraction and dictionary-based skill discovery; uploaded files are never persisted."""

import re
from io import BytesIO
from pathlib import Path

from sortivra.domain.skills import SkillNormaliser

MAX_NGRAM = 4
MAX_PDF_PAGES = 30
MAX_TEXT_CHARS = 200_000
MAX_DOCX_UNCOMPRESSED = 50 * 1024 * 1024  # zip-bomb guard
WORD = re.compile(r"[\w+#.]+", re.UNICODE)


class CvReadError(ValueError):
    """The uploaded file is unsupported or unreadable."""


def extract_text(filename: str, content: bytes) -> str:
    """Extract PDF, DOCX, or TXT text (capped at 200k characters) in O(file size) time and space."""
    return _extract(filename, content)[:MAX_TEXT_CHARS]


def _extract(filename: str, content: bytes) -> str:
    suffix = Path(filename).suffix.casefold()
    if suffix not in (".txt", ".docx", ".pdf"):
        raise CvReadError("only PDF, DOCX, and TXT files are supported")
    try:
        if suffix == ".txt":
            return content.decode("utf-8", errors="replace")
        if suffix == ".docx":
            import zipfile

            import docx

            with zipfile.ZipFile(BytesIO(content)) as archive:
                if sum(info.file_size for info in archive.infolist()) > MAX_DOCX_UNCOMPRESSED:
                    raise CvReadError("the file is too large once unpacked")
            document = docx.Document(BytesIO(content))
            cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells]
            return "\n".join([paragraph.text for paragraph in document.paragraphs] + cells)
        import pdfplumber

        with pdfplumber.open(BytesIO(content)) as pdf:
            return "\n".join(page.extract_text() or "" for page in pdf.pages[:MAX_PDF_PAGES])
    except Exception as error:  # parser libraries raise many unrelated types on corrupt input
        raise CvReadError("the file could not be read") from error


def extract_skills(text: str, normaliser: SkillNormaliser, vocabulary: frozenset[str] = frozenset()) -> list[str]:
    """Find known skills via longest-match hash-set lookups of 1..4-word n-grams in O(4t) expected time."""
    words = [word.strip(".").casefold() for word in WORD.findall(text)]
    found: set[str] = set()
    start = 0
    while start < len(words):
        for size in range(min(MAX_NGRAM, len(words) - start), 0, -1):  # longest match wins
            phrase = " ".join(words[start : start + size])
            canonical = normaliser.normalise(phrase)
            if canonical in vocabulary or phrase in normaliser.aliases:
                found.add(canonical)
                start += size
                break
        else:
            start += 1
    return sorted(found)


def estimate_years(text: str) -> float | None:
    """Find the largest stated years-of-experience value in O(t) time and O(1) space."""
    values = [float(m) for m in re.findall(r"\b(\d{1,2}(?:\.\d+)?)\s*\+?\s*(?:years?|năm)\b", text, re.IGNORECASE)]
    return max(values) if values else None
