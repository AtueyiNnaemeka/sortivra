"""Pure helpers of scripts/build_display_labels.py (the model itself is not needed)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "scripts"))

import build_display_labels as build  # noqa: E402


def test_vietnamese_detection_includes_plain_accents():
    assert build.VI.search("Bán Hàng") and build.VI.search("tài chính") and build.VI.search("đ")
    assert not build.VI.search("Sales Executive")


def test_english_segments_are_kept_and_only_vietnamese_ones_translated():
    segments = build.title_segments("Nhân Viên Kinh Doanh - Sales Executive")
    assert segments == [("Nhân Viên Kinh Doanh", True), (" - ", False), ("Sales Executive", False)]
    label = build.assemble_title("Nhân Viên Kinh Doanh - Sales Executive", {"nhân viên kinh doanh": "Sales Executive"})
    assert label == "Sales Executive"  # bilingual duplicate collapsed


def test_acronyms_are_restored_and_half_translations_rejected():
    assert build.assemble_title("Trợ Lý CEO", {"trợ lý ceo": "Ceo Assistant"}) == "CEO Assistant"
    assert build.assemble_title("Kế Toán - Thuế", {"kế toán": "Accountant"}) is None  # a segment left untranslated
    assert build.assemble_title("Kế Toán", {"kế toán": "Kế toán"}) is None  # the model echoed Vietnamese


def test_model_filler_and_inventions_are_rejected():
    assert not build.acceptable("Organisation", "Chủ Quản TE")
    assert build.acceptable("Event Organisation", "Tổ chức sự kiện")
    assert build.clean_skill("I'm a pain in the ass.", "chịu khó") is None  # a sentence, not a skill
    assert build.clean_skill("The candidate needs skill: hard work.", "chịu khó") == "hard work"
    raw = "The candidate needs skill: the window operating system."
    assert build.clean_skill(raw, "hệ điều hành windows") == "window operating system"


def test_dedupe_parts():
    assert build.dedupe_parts("Accountant (Accountant)") == "Accountant"
    assert build.dedupe_parts("Developer (ReactJS + React Native)") == "Developer (ReactJS + React Native)"
