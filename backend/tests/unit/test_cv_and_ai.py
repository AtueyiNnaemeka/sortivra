import io

import docx
import numpy as np
import pytest
from sortivra.ai.cv_parser import CvReadError, estimate_years, extract_skills, extract_text
from sortivra.ai.similarity import cosine_similarity, normalise_rows


def test_txt_skill_extraction_uses_vocabulary_and_aliases(normaliser):
    text = "Senior dev. 5+ years. Skills: JS, Machine Learning and project management; PostgreSQL."
    skills = extract_skills(text, normaliser, frozenset({"project management"}))
    assert skills == ["javascript", "machine learning", "postgresql", "project management"]


def test_docx_extraction_includes_tables():
    document = docx.Document()
    document.add_paragraph("Python developer")
    table = document.add_table(rows=1, cols=1)
    table.cell(0, 0).text = "SQL"
    buffer = io.BytesIO()
    document.save(buffer)
    text = extract_text("cv.docx", buffer.getvalue())
    assert "Python developer" in text and "SQL" in text


@pytest.mark.parametrize("name,content", [("cv.exe", b"x"), ("cv.pdf", b"not a pdf"), ("cv.docx", b"not a zip")])
def test_unreadable_or_unsupported_files(name, content):
    with pytest.raises(CvReadError):
        extract_text(name, content)


def test_estimate_years():
    assert estimate_years("3 years at X and 5+ years total") == 5.0
    assert estimate_years("no numbers") is None


def test_cosine_similarity_matches_numpy_and_clips():
    jobs = normalise_rows(np.array([[1, 0], [0, 1], [-1, 0], [0, 0]], dtype=np.float32))
    result = cosine_similarity((2.0, 0.0), jobs)
    assert result.tolist() == [1.0, 0.0, 0.0, 0.0]  # orthogonal, opposite (clipped), zero vector
    assert cosine_similarity((), jobs).tolist() == [0, 0, 0, 0]
    assert cosine_similarity((0.0, 0.0), jobs).tolist() == [0, 0, 0, 0]


def test_longest_match_hides_sub_phrases(normaliser):
    vocabulary = frozenset({"microsoft excel", "microsoft", "excel", "data"})
    assert extract_skills("Skilled in Microsoft Excel and data", normaliser, vocabulary) == ["data", "microsoft excel"]


def test_docx_zip_bomb_and_text_cap(monkeypatch):
    from sortivra.ai import cv_parser

    monkeypatch.setattr(cv_parser, "MAX_DOCX_UNCOMPRESSED", 10)
    buffer = io.BytesIO()
    docx.Document().save(buffer)
    with pytest.raises(CvReadError):
        extract_text("cv.docx", buffer.getvalue())
    monkeypatch.setattr(cv_parser, "MAX_TEXT_CHARS", 5)
    assert extract_text("cv.txt", b"abcdefghij") == "abcde"


def test_translator_segmentation_keeps_layout_and_technical_lists():
    from sortivra.ai.translator import join_segments, split_segments

    text = "- Có kinh nghiệm (SQL, Python). Biết tiếng Anh.\n\nƯu tiên Java."
    segments = split_segments(text)
    verbatim = [seg for _, seg, keep in segments if keep and seg]
    assert "(SQL, Python)" in verbatim  # English-only parenthetical is never sent to the model
    assert [p for p, _, _ in segments][0].startswith("\n- ")
    rebuilt = join_segments([p for p, _, _ in segments], [seg for _, seg, _ in segments])
    assert "\n\n" in rebuilt and rebuilt.startswith("- ")


def test_translator_cache_is_lru_and_reports_hits(tmp_path):
    from sortivra.ai.translator import Translator

    translator = Translator(tmp_path, cache_size=2)
    translator.translate_text = lambda text: text.upper()  # type: ignore[method-assign]
    assert translator.translate_cached(("a", "d"), "x") == ("X", False)
    assert translator.translate_cached(("a", "d"), "x") == ("X", True)
    translator.translate_cached(("b", "d"), "y")
    translator.translate_cached(("c", "d"), "z")  # evicts ("a","d")
    assert translator.translate_cached(("a", "d"), "x")[1] is False
