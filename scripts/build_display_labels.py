"""Build English display labels for Vietnamese job titles and skill names, once, offline.

Usage: python scripts/build_display_labels.py [data/processed/vietjobs.jsonl] [data/processed/display_en.json]

Why offline: ~38k distinct Vietnamese skill names and ~16k titles appear in results. Translating them per request
would be slow and non-deterministic; translating them once with the same local opus-mt model as the
"Translate this ad" button gives a fixed lookup table the API serves in O(1) per label. The API still receives
and matches the ORIGINAL values; only what an English reader sees changes. Curated labels in the frontend
(frontend/src/i18n/dataLabels.ts) take priority over these machine labels.
"""

from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend" / "src"))

from sortivra.ai.translator import Translator  # noqa: E402

VI = re.compile(r"[ăâđêôơưạảãấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏõốồổỗộớờởỡợụủũứừửữựỳỵỷỹ]", re.I)
# A short frame makes the model treat the text as a noun phrase, not a sentence ("chịu khó" -> "hard work").
SKILL_FRAME, TITLE_FRAME = "Ứng viên cần có kỹ năng: {}.", "Vị trí: {}"
# Outputs that read as a sentence or a reply are worse than the original: keep the Vietnamese instead.
REJECT = re.compile(r"\b(I|I'm|me|my|you|your|we|he|she)\b|\?|!", re.I)
# opus-mt adds a determiner or pronoun to bare noun phrases ("the window operating system", "his settings skills")
LEADING = re.compile(r"^(?:the|a|an|to|his|her|its|their|our)\s+", re.I)
SMALL = {"a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"}


def after_colon(text: str) -> str | None:
    head, sep, tail = text.partition(":")
    return tail.strip() if sep and len(head) < 40 else None


def tidy(text: str) -> str:
    return LEADING.sub("", text).strip() or text


def clean_skill(raw: str, original: str) -> str | None:
    text = after_colon(raw)
    if not text:
        return None
    text = text.strip().rstrip(".").strip()
    if not text or REJECT.search(text) or len(text) > 3 * len(original) + 10:
        return None
    text = tidy(text)
    if text[:1].isupper() and not text[:2].isupper():
        text = text[0].lower() + text[1:]  # skills display in lower case like the rest ("python", "sql")
    return text


def title_case(text: str) -> str:
    words = text.split(" ")
    out = []
    for i, word in enumerate(words):
        if word.isupper() and len(word) > 1:  # acronyms: HR, IT, QA
            out.append(word)
        elif i and word.lower() in SMALL:
            out.append(word.lower())
        else:
            out.append(word[:1].upper() + word[1:])
    return " ".join(out)


def clean_title(raw: str, original: str) -> str | None:
    text = after_colon(raw) or raw
    text = tidy(text.strip().rstrip(".").strip())
    if not text or REJECT.search(text) or len(text) > 3 * len(original) + 10:
        return None
    return title_case(text)


def translate_all(
    translator: Translator, items: list[str], frame: str, clean, label: str, beam: int = 2
) -> dict[str, str]:
    out: dict[str, str] = {}
    items = sorted(items, key=len)  # similar lengths per batch => little padding => ~2x faster on CPU
    started, step = time.time(), 512
    for start in range(0, len(items), step):
        chunk = items[start : start + step]
        raw = translator.translate_phrases([frame.format(item) for item in chunk], beam_size=beam)
        for original, text in zip(chunk, raw, strict=True):
            label_en = clean(text, original)
            if label_en:
                out[original] = label_en
        done = start + len(chunk)
        rate = done / max(time.time() - started, 1e-6)
        print(
            f"{label}: {done}/{len(items)} ({rate:.0f}/s, ~{(len(items) - done) / rate / 60:.1f} min left)", flush=True
        )
    return out


def main() -> None:
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "data" / "processed" / "vietjobs.jsonl"
    target = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "data" / "processed" / "display_en.json"
    skill_df: dict[str, int] = {}
    titles: set[str] = set()
    with source.open(encoding="utf-8") as handle:
        for line in handle:
            job = json.loads(line)
            for skill in {s.casefold() for s in job.get("skills") or [] if VI.search(s)}:
                skill_df[skill] = skill_df.get(skill, 0) + 1
            if VI.search(job.get("title") or ""):
                titles.add(job["title"])
    translator = Translator(ROOT / "data" / "models" / "opus-mt-vi-en-ct2", compute_type="int8")
    result: dict[str, object] = {"model": "opus-mt-vi-en (CTranslate2, int8)", "titles": {}, "skills": {}}

    def save() -> None:
        target.write_text(json.dumps(result, ensure_ascii=False, sort_keys=True), encoding="utf-8")
        print(f"saved {target}: {len(result['titles'])} titles, {len(result['skills'])} skills", flush=True)

    # Most-seen first, saving after each phase, so a partial run is already useful.
    common = [s for s, df in skill_df.items() if df >= 2]
    result["skills"] = translate_all(translator, common, SKILL_FRAME, clean_skill, "skills (2+ ads)")
    save()
    # titles are Title Cased in the data; the model reads lower case far better ("Business Dataist" otherwise)
    lowered: dict[str, list[str]] = {}
    for title in titles:
        lowered.setdefault(title.casefold(), []).append(title)
    raw = translate_all(translator, list(lowered), TITLE_FRAME, clean_title, "titles")
    result["titles"] = {t: en for low, en in raw.items() for t in lowered[low]}
    save()
    rare = [s for s, df in skill_df.items() if df == 1]
    rare_map = translate_all(translator, rare, SKILL_FRAME, clean_skill, "skills (1 ad)", beam=1)
    result["skills"] = {**result["skills"], **rare_map}  # type: ignore[dict-item]
    save()


if __name__ == "__main__":
    main()
