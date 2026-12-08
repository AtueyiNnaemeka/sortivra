"""Build English display labels for Vietnamese job titles and skill names, once, offline.

Usage: python scripts/build_display_labels.py [vietjobs.jsonl] [display_en.json]   (incremental; ~30 min from scratch)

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

# Any accented Latin letter means "not plain English": Vietnamese-only letters (ơ, đ) miss words such as "bán hàng".
VI = re.compile(r"[\u00C0-\u024F\u1E00-\u1EFF]")
# A short frame makes the model treat the text as a noun phrase, not a sentence ("chịu khó" -> "hard work").
SKILL_FRAME, TITLE_FRAME = "Ứng viên cần có kỹ năng: {}.", "Vị trí: {}"
# Outputs that read as a sentence or a reply are worse than the original: keep the Vietnamese instead.
REJECT = re.compile(r"\b(I|I'm|me|my|you|your|we|he|she)\b|\?|!", re.I)
# opus-mt adds a determiner or pronoun to bare noun phrases ("the window operating system", "his settings skills")
LEADING = re.compile(r"^(?:the|a|an|to|his|her|its|their|our)\s+", re.I)
# Words the model invents for this domain ("chịu khó" -> "slave", "dân dụng" -> "citizen"): drop the label instead.
HALLUCINATED = re.compile(r"\b(slave|salve|crime|criminal|ministerial|citizen|weld|prison|kill|sexy|drug)\w*", re.I)
GLOSSARY_PATH = ROOT / "backend" / "config" / "title_glossary_en.json"
SEGMENT_CACHE = ROOT / "data" / "processed" / "title_segments_en.json"
SMALL = {"a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"}


def after_colon(text: str) -> str | None:
    head, sep, tail = text.partition(":")
    return tail.strip() if sep and len(head) < 40 else None


def acceptable(text: str, source: str = "") -> bool:
    """A label is only shown if it is plainly English: no Vietnamese echoed back, no invented words."""
    if not text or VI.search(text) or HALLUCINATED.search(text):
        return False
    # the model's favourite filler for an unknown phrase; only keep it when the source says "tổ chức" (organise)
    return not (re.search(r"\borgani[sz]ation\b", text, re.I) and "tổ chức" not in source.casefold())


def tidy(text: str) -> str:
    return LEADING.sub("", text).strip() or text


def clean_skill(raw: str, original: str) -> str | None:
    text = after_colon(raw)
    if not text:
        return None
    text = text.strip().rstrip(".").strip()
    if not text or REJECT.search(text) or len(text) > 3 * len(original) + 10 or not acceptable(text, original):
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
    if not text or REJECT.search(text) or len(text) > 3 * len(original) + 10 or not acceptable(text, original):
        return None
    return title_case(text)


# Titles mix languages ("Nhân Viên Kinh Doanh - Sales Executive", "Trợ Lý CEO"): split on separators, keep English
# segments exactly as written and translate only the Vietnamese ones, then restore the original's acronyms.
TITLE_SPLIT = re.compile(r"(\s*[-–|/()]\s*|\s*,\s*)")
ACRONYM = re.compile(r"\b[A-Z][A-Za-z0-9.+#]*[A-Z0-9+#][A-Za-z0-9+#]*\b")  # CEO, IT, QA, FullStack, PHP, C#
REPEAT = re.compile(r"\b(\w+)(?:\s+\1\b)+", re.I)


def title_segments(title: str) -> list[tuple[str, bool]]:
    """(text, needs_translation) pieces; separators and English segments pass through unchanged."""
    return [(part, bool(VI.search(part))) for part in TITLE_SPLIT.split(title) if part]


def dedupe_parts(label: str) -> str:
    """'Sales Executive - Sales Executive' (bilingual titles) -> 'Sales Executive': drop a repeated part and its separator."""
    pieces = TITLE_SPLIT.split(label)
    seen: set[str] = set()
    out: list[str] = []
    for piece in pieces:
        key = piece.strip().casefold()
        if not TITLE_SPLIT.fullmatch(piece) and key:
            if key in seen:
                if out and TITLE_SPLIT.fullmatch(out[-1]) and out[-1].strip() not in "()":
                    out.pop()
                continue
            seen.add(key)
        out.append(piece)
    return re.sub(r"\s*\(\s*\)", "", "".join(out)).strip()  # "Accountant (Accountant)" -> "Accountant"


def assemble_title(title: str, translated: dict[str, str]) -> str | None:
    out = []
    for part, vietnamese in title_segments(title):
        if not vietnamese:
            out.append(part)
            continue
        text = translated.get(part.strip().casefold())
        if not text:
            return None
        for acronym in ACRONYM.findall(part):  # "Trợ Lý CEO" -> "Ceo Assistant" -> "CEO Assistant"
            text = re.sub(rf"\b{re.escape(acronym)}\b", acronym, text, flags=re.I)
        out.append(REPEAT.sub(r"\1", text))
    label = dedupe_parts("".join(out).strip())
    return label if acceptable(label, title) else None  # a half-translated title is worse than the original


def translate_titles(translator: Translator, titles: set[str]) -> dict[str, str]:
    """Glossary first (hand-translated frequent segments), then cached machine output, then the model."""
    pieces = {part.strip().casefold() for title in titles for part, vietnamese in title_segments(title) if vietnamese}
    glossary = {k: v for k, v in json.loads(GLOSSARY_PATH.read_text(encoding="utf-8")).items() if not k.startswith("_")}
    cache = json.loads(SEGMENT_CACHE.read_text(encoding="utf-8")) if SEGMENT_CACHE.exists() else {}
    todo = [p for p in pieces if p not in glossary and p not in cache]
    cache.update(translate_all(translator, todo, TITLE_FRAME, clean_title, "title segments"))
    for missing in todo:
        cache.setdefault(missing, "")  # "" = tried and rejected; not retried on the next run
    SEGMENT_CACHE.write_text(json.dumps(cache, ensure_ascii=False, sort_keys=True), encoding="utf-8")
    translated = {**{k: v for k, v in cache.items() if v}, **glossary}
    print(f"title segments: {sum(p in glossary for p in pieces)} from the glossary, {len(todo)} translated now")
    labels = {title: assemble_title(title, translated) for title in titles}
    return {title: label for title, label in labels.items() if label and label != title}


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
    """Incremental: labels already in the output file are kept, so a re-run only translates what is new or missing."""
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    source = Path(args[0]) if args else ROOT / "data" / "processed" / "vietjobs.jsonl"
    target = Path(args[1]) if len(args) > 1 else ROOT / "data" / "processed" / "display_en.json"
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
    previous = json.loads(target.read_text(encoding="utf-8")) if target.exists() else {}
    done = {k: tidy(v) for k, v in (previous.get("skills") or {}).items() if k in skill_df}
    skills = {k: v for k, v in done.items() if acceptable(v, k)}
    result: dict[str, object] = {"model": "opus-mt-vi-en (CTranslate2, int8)", "titles": {}, "skills": skills}

    def save() -> None:
        target.write_text(json.dumps(result, ensure_ascii=False, sort_keys=True), encoding="utf-8")
        print(f"saved {target}: {len(result['titles'])} titles, {len(result['skills'])} skills", flush=True)

    # Most-seen first, saving after each phase, so a partial run is already useful.
    common = [s for s, df in skill_df.items() if df >= 2 and s not in done]
    skills.update(translate_all(translator, common, SKILL_FRAME, clean_skill, "skills (2+ ads)"))
    save()
    result["titles"] = translate_titles(translator, titles)
    save()
    rare = [s for s, df in skill_df.items() if df == 1 and s not in done]
    skills.update(translate_all(translator, rare, SKILL_FRAME, clean_skill, "skills (1 ad)", beam=1))
    save()


if __name__ == "__main__":
    main()
