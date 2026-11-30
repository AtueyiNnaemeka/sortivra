import math
import random

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st
from sortivra.domain.models import Job
from sortivra.dsa.avl_tree import AVLTree
from sortivra.dsa.binary_search import SearchStats, lower_bound, prefix_suggest
from sortivra.dsa.facet_index import FacetIndex
from sortivra.dsa.hash_index import JobHashIndex, skill_overlap
from sortivra.dsa.inverted_index import InvertedIndex
from sortivra.dsa.top_k_heap import TopKHeap


# --- F5/F6 heap -------------------------------------------------------------
@given(st.lists(st.floats(0, 1, allow_nan=False), max_size=200), st.integers(1, 50))
def test_heap_equals_full_sort(scores, k):
    items = [((score, -i), i) for i, score in enumerate(scores)]
    heap = TopKHeap(k)
    for key, value in items:
        heap.offer(key, value)
    expected = [value for _, value in sorted(items, reverse=True)[:k]]
    assert heap.extract_descending() == expected


def test_heap_1000_random_cases():
    rng = random.Random(7)
    for _ in range(1000):
        n, k = rng.randint(0, 120), rng.randint(1, 50)
        items = [((round(rng.random(), 2), -i), i) for i in range(n)]
        heap = TopKHeap(k)
        for key, value in items:
            heap.offer(key, value)
        assert heap.extract_descending() == [v for _, v in sorted(items, reverse=True)[:k]]


def test_heap_rejects_bad_capacity_and_counts_comparisons():
    with pytest.raises(ValueError):
        TopKHeap(0)
    heap = TopKHeap(1)
    heap.offer((1.0,), "a")
    heap.offer((2.0,), "b")
    assert heap.comparisons > 0 and heap.extract_descending() == ["b"]


def test_heap_k_larger_than_input_and_empty():
    heap = TopKHeap(50)
    assert heap.extract_descending() == []
    for i in range(3):
        heap.offer((float(i),), i)
    assert heap.extract_descending() == [2, 1, 0]


# --- F8 AVL ----------------------------------------------------------------
def test_avl_height_bound_after_10000_inserts():
    tree, rng = AVLTree(), random.Random(1)
    for i in range(10_000):
        tree.insert((rng.random() * 1e6, i), i)
    assert tree.height <= 1.44 * math.log2(10_000 + 2)


def test_avl_sorted_inserts_stay_balanced():
    tree = AVLTree()
    for i in range(5000):
        tree.insert((float(i), i), i)
    assert tree.height <= 1.44 * math.log2(5002)


@given(st.lists(st.integers(0, 100), max_size=100), st.integers(0, 100), st.integers(0, 100))
@settings(max_examples=60)
def test_avl_range_matches_filter(values, a, b):
    low, high = min(a, b), max(a, b)
    tree = AVLTree()
    for i, value in enumerate(values):
        tree.insert((float(value), i), i)
    assert tree.range(low, high) == {i for i, v in enumerate(values) if low <= v <= high}


def test_avl_open_ended_ranges_and_duplicate_keys():
    tree = AVLTree()
    for i, value in enumerate([5, 5, 5, 1, 9]):
        tree.insert((float(value), i), i)
    tree.insert((5.0, 0), 0)  # same key replaces, never duplicates
    assert tree.range(5, None) == {0, 1, 2, 4}
    assert tree.range(None, 4) == {3}
    assert AVLTree().range(None, None) == set()


# --- F7 binary search ------------------------------------------------------
def test_binary_search_edges():
    assert lower_bound([], "ab") == 0
    assert lower_bound(["abc"], "abc") == 0
    assert lower_bound(["abc"], "abd") == 1
    assert lower_bound(["a", "b", "b", "b", "c"], "b") == 1  # first of duplicates
    assert prefix_suggest([], "ab") == []
    assert prefix_suggest(["abc"], "a") == []  # needs 2+ characters


def test_prefix_suggest_limit_and_case():
    keys = sorted(["python", "pytorch", "pyspark", "pydantic", "java"])
    assert [keys[i] for i in prefix_suggest(keys, "PY", 2)] == ["pydantic", "pyspark"]
    assert prefix_suggest(keys, "zz") == []


@given(st.lists(st.text("abc", min_size=1, max_size=4), max_size=60), st.text("abc", min_size=2, max_size=3))
def test_binary_search_matches_linear(words, query):
    keys = sorted(words)
    expected = [i for i, key in enumerate(keys) if key.startswith(query)][:8]
    assert prefix_suggest(keys, query, 8) == expected


def test_lower_bound_counts_logarithmic_comparisons():
    keys, stats = [f"{i:06d}" for i in range(50_000)], SearchStats()
    lower_bound(keys, "025000", stats)
    assert stats.comparisons <= 17


# --- F4 / F9 / F1 / F3 ------------------------------------------------------
def test_inverted_index_overlap_counts():
    index = InvertedIndex()
    index.add(0, frozenset({"a", "b"}))
    index.add(1, frozenset({"b"}))
    index.add(2, frozenset({"c"}))
    assert index.retrieve(frozenset({"a", "b", "zzz"})) == {0: 2, 1: 1}
    assert index.retrieve(frozenset()) == {}
    assert index.postings_size("b") == 2


def test_facet_index_union_case_insensitive_and_counts():
    facets = FacetIndex()
    facets.add("city", "Hanoi", 1)
    facets.add("city", "hanoi", 2)
    facets.add("city", "Hue", 3)
    facets.add("city", None, 4)
    assert facets.match("city", frozenset({"HANOI", "hue"})) == {1, 2, 3}
    assert facets.match("missing", frozenset({"x"})) == set()
    assert facets.counts("city") == [("hanoi", 2), ("hue", 1)]


def test_hash_index_and_skill_overlap():
    index = JobHashIndex()
    job = Job(job_id="j1", title="t", skills=frozenset({"a"}))
    index.add(job)
    assert index.get("j1") is job and index.get("nope") is None
    assert skill_overlap(frozenset({"a", "b"}), frozenset({"a", "c"})) == (frozenset({"a"}), frozenset({"c"}))
