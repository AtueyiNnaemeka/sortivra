"""Optional Vietnamese -> English machine translation of job-ad text (self-hosted, CPU only).

Uses the Helsinki-NLP opus-mt-vi-en Marian model converted for CTranslate2 (no PyTorch needed). The model is
loaded lazily on the first request, so start-up stays fast and the feature costs nothing when unused.
Translations are cached per (job_id, field) so each ad is translated at most once per process.
"""

from __future__ import annotations

import logging
import re
import threading
from collections import OrderedDict
from pathlib import Path

logger = logging.getLogger("sortivra.translate")

MODEL_REPO = "gaudi/opus-mt-vi-en-ctranslate2"
MODEL_NAME = "opus-mt-vi-en"
MAX_SEGMENT_CHARS = 400
MAX_INPUT_CHARS = 12_000
_SENTENCE_END = re.compile(r"(?<=[.!?;])\s+")
_BULLET = re.compile(r"^\s*(?:[-•*+–·]|\d+[.)])\s*")


class TranslatorUnavailable(RuntimeError):
    """Raised when the optional dependencies or the model files are missing."""


_ASCII_PAREN = re.compile(r"(\([^()]*\))")


def _has_vietnamese(text: str) -> bool:
    return any(ord(ch) > 127 for ch in text)


def split_segments(text: str) -> list[tuple[str, str, bool]]:
    """Split text into (prefix, segment, verbatim) triples, keeping line breaks and bullets, in O(n) time and space.

    Marian models degrade on long inputs, so each line is cut at sentence ends and then at MAX_SEGMENT_CHARS. A
    parenthesised group with no Vietnamese letters, e.g. "(SQL, Python, Spark..)", is kept verbatim because the model
    tends to drop or mangle technical lists. The prefix carries the original newline/bullet so layout can be rebuilt.
    """
    segments: list[tuple[str, str, bool]] = []
    for line in text.replace("\r\n", "\n").split("\n"):
        if not line.strip():
            segments.append(("\n", "", True))
            continue
        bullet = _BULLET.match(line)
        prefix = (line[: bullet.end()].rstrip() + " ") if bullet else ""
        body = (line[bullet.end() :] if bullet else line).strip()
        lead = "\n" + prefix
        for sentence in _SENTENCE_END.split(body):
            for part in _ASCII_PAREN.split(sentence):
                part = part.strip()
                if not part:
                    continue
                if _ASCII_PAREN.fullmatch(part) and not _has_vietnamese(part):
                    segments.append((lead if lead else " ", part, True))
                    lead = " "
                    continue
                if not any(ch.isalnum() for ch in part):  # stray punctuation after a parenthetical: keep as is
                    segments.append(("", part, True))
                    continue
                while len(part) > MAX_SEGMENT_CHARS:
                    cut = part.rfind(" ", 0, MAX_SEGMENT_CHARS)
                    cut = cut if cut > 0 else MAX_SEGMENT_CHARS
                    segments.append((lead, part[:cut].strip(), False))
                    lead = " "
                    part = part[cut:].strip()
                if part:
                    segments.append((lead, part, False))
                    lead = " "
    return segments


def join_segments(prefixes: list[str], translated: list[str]) -> str:
    """Rebuild the text from prefixes and translated segments in O(n) time and space."""
    return "".join(p + piece for p, piece in zip(prefixes, translated, strict=True)).strip()


class Translator:
    """Lazy, thread-safe vi->en translator with an LRU result cache."""

    def __init__(self, model_dir: Path, cache_size: int = 512, compute_type: str = "default") -> None:
        self.model_dir = model_dir
        self.compute_type = compute_type
        self._translator = None
        self._sp_source = None
        self._sp_target = None
        self._lock = threading.Lock()
        self._cache: OrderedDict[tuple[str, str], str] = OrderedDict()
        self._cache_size = cache_size

    @property
    def loaded(self) -> bool:
        return self._translator is not None

    def available(self) -> bool:
        """Return whether the optional packages are importable, in O(1) time and space."""
        try:
            import ctranslate2  # noqa: F401
            import sentencepiece  # noqa: F401
        except ImportError:
            return False
        return True

    def _ensure_loaded(self) -> None:
        if self._translator is not None:
            return
        try:
            import ctranslate2
            import sentencepiece
        except ImportError as exc:
            raise TranslatorUnavailable("install the 'translate' extra: pip install -e .[translate]") from exc
        if not (self.model_dir / "model.bin").exists():
            logger.info("downloading %s to %s (one-off, ~140 MB)", MODEL_REPO, self.model_dir)
            try:
                from huggingface_hub import snapshot_download

                snapshot_download(MODEL_REPO, local_dir=str(self.model_dir))
            except Exception as exc:  # noqa: BLE001 - offline, disk full, hub error: all mean "unavailable"
                raise TranslatorUnavailable(f"model not available: {exc}") from exc
        self._translator = ctranslate2.Translator(
            str(self.model_dir), device="cpu", inter_threads=1, intra_threads=4, compute_type=self.compute_type
        )
        self._sp_source = sentencepiece.SentencePieceProcessor(str(self.model_dir / "source.spm"))
        self._sp_target = sentencepiece.SentencePieceProcessor(str(self.model_dir / "target.spm"))

    def translate_text(self, text: str) -> str:
        """Translate Vietnamese text to English in O(n) time on CPU, batching every segment at once."""
        segments = split_segments(text[:MAX_INPUT_CHARS])
        todo = [(i, seg) for i, (_, seg, keep) in enumerate(segments) if seg and not keep]
        translated = [seg for _, seg, _ in segments]
        with self._lock:
            self._ensure_loaded()
            assert self._translator and self._sp_source and self._sp_target
            if todo:
                tokens = [[*self._sp_source.encode(seg, out_type=str), "</s>"] for _, seg in todo]
                results = self._translator.translate_batch(
                    tokens, beam_size=2, max_decoding_length=512, max_batch_size=16, batch_type="examples"
                )
                for (i, _), result in zip(todo, results, strict=True):
                    translated[i] = self._sp_target.decode(result.hypotheses[0])
        for i in range(1, len(segments)):  # "... languages. (SQL, Python)" -> "... languages (SQL, Python)."
            if segments[i][2] and _ASCII_PAREN.fullmatch(segments[i][1]) and translated[i - 1][-1:] in ".!?":
                closing = translated[i - 1][-1]
                translated[i - 1] = translated[i - 1][:-1]
                if i + 1 < len(segments) and not segments[i + 1][0] and segments[i + 1][1] in ".!?;":
                    continue
                translated[i] += closing
        return join_segments([p for p, _, _ in segments], translated)

    def translate_phrases(self, phrases: list[str], beam_size: int = 2) -> list[str]:
        """Translate many short phrases (labels, not ads) in one batched call: O(total tokens) on CPU."""
        with self._lock:
            self._ensure_loaded()
            assert self._translator and self._sp_source and self._sp_target
            tokens = [[*self._sp_source.encode(p, out_type=str), "</s>"] for p in phrases]
            results = self._translator.translate_batch(
                tokens, beam_size=beam_size, max_decoding_length=64, max_batch_size=128, batch_type="examples"
            )
            return [self._sp_target.decode(r.hypotheses[0]) for r in results]

    def translate_cached(self, key: tuple[str, str], text: str) -> tuple[str, bool]:
        """Return (translation, was_cached); LRU eviction keeps memory bounded, O(1) per lookup."""
        hit = self._cache.get(key)
        if hit is not None:
            self._cache.move_to_end(key)
            return hit, True
        result = self.translate_text(text)
        self._cache[key] = result
        if len(self._cache) > self._cache_size:
            self._cache.popitem(last=False)
        return result, False
