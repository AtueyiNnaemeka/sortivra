import random

import pytest
from hypothesis import given
from hypothesis import strategies as st
from sortivra.evaluation.baselines.sorting import SORTS, SortStats
from sortivra.evaluation.benchmark_runner import default_sizes, p95, run_suite
from sortivra.evaluation.quality_metrics import evaluate, f1_at_k, precision_at_k, recall_at_k


@pytest.mark.parametrize("name", sorted(SORTS))
@given(st.lists(st.integers(-50, 50), max_size=80))
def test_every_sort_matches_python_sorted(name, values):
    items = [((float(v), -i), i) for i, v in enumerate(values)]
    assert SORTS[name](items, SortStats()) == sorted(items, key=lambda item: item[0])


def test_sorts_count_comparisons():
    items = [((random.random(),), i) for i in range(100)]
    for sorter in SORTS.values():
        stats = SortStats()
        sorter(items, stats)
        assert stats.comparisons > 0


def test_metrics():
    ranked = ["a", "b", "c", "d"]
    assert precision_at_k(ranked, {"a", "c", "z"}, 4) == 0.5
    assert recall_at_k(ranked, {"a", "c", "z"}, 4) == pytest.approx(2 / 3)
    assert f1_at_k(ranked, {"a", "c", "z"}, 4) == pytest.approx(2 * 0.5 * (2 / 3) / (0.5 + 2 / 3))
    assert recall_at_k(ranked, set(), 4) == 0 and f1_at_k(ranked, {"q"}, 4) == 0


def test_evaluate_strict_and_lenient():
    rankings = {"p1": ["a", "b"], "p2": ["x"]}
    labels = {"p1": {"a": 2, "b": 1}, "p2": {"x": 0}}
    assert evaluate(rankings, labels, 2)["precision"] == 0.5 and evaluate(rankings, labels, 2)["profiles"] == 1
    assert evaluate(rankings, labels, 2, minimum_label=1)["precision"] == 1.0
    assert evaluate({}, {}, 2)["profiles"] == 0


def test_helpers():
    assert p95(list(range(1, 101))) == 95
    assert default_sizes(3000) == [100, 500, 1000, 3000]


def test_benchmark_suite_is_correct_and_complete(seeded):
    from sortivra.infrastructure.repositories.jobs import JobRepository

    with seeded[1]() as session:
        jobs = JobRepository(session).load_jobs()
    rows = run_suite(jobs, [10, 30], repetitions=2, seed=42, quadratic_cap=10)
    algorithms = {row["algorithm"] for row in rows}
    assert {
        "index_build",
        "linear_scan",
        "inverted_index",
        "heap_top_k",
        "bubble_sort",
        "insertion_sort",
        "merge_sort",
        "quick_sort",
        "heap_sort",
        "binary_search_iterative",
        "binary_search_recursive",
        "pipeline_baseline",
        "pipeline_optimised",
    } <= algorithms
    assert all(row["correctness_passed"] in (True, None) for row in rows)
    assert any(row["note"].startswith("skipped") for row in rows)  # quadratic cap honoured at M > 10
    assert all(row["seed"] == 42 for row in rows)
