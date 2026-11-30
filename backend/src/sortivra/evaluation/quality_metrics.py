"""Precision@K, Recall@K and F1@K over a manually labelled relevance set (PRD 13.3)."""

from __future__ import annotations

RELEVANT, PARTIAL, NOT_RELEVANT = 2, 1, 0


def precision_at_k(ranked: list[str], relevant: set[str], k: int) -> float:
    """Share of the top k that is relevant, in O(k) time."""
    top = ranked[:k]
    return sum(job in relevant for job in top) / k if k else 0.0


def recall_at_k(ranked: list[str], relevant: set[str], k: int) -> float:
    """Share of all relevant jobs found in the top k, in O(k) time; 0 when none are relevant."""
    return sum(job in relevant for job in ranked[:k]) / len(relevant) if relevant else 0.0


def f1_at_k(ranked: list[str], relevant: set[str], k: int) -> float:
    """Harmonic mean of precision and recall at k."""
    precision, recall = precision_at_k(ranked, relevant, k), recall_at_k(ranked, relevant, k)
    return 2 * precision * recall / (precision + recall) if precision + recall else 0.0


def evaluate(
    rankings: dict[str, list[str]], labels: dict[str, dict[str, int]], k: int, minimum_label: int = RELEVANT
) -> dict[str, float]:
    """Macro-average the three metrics over profiles that have at least one relevant job.

    ``minimum_label`` 2 is strict (relevant only); 1 is lenient (partially relevant counts).
    """
    rows = []
    for profile_id, ranked in rankings.items():
        relevant = {job for job, label in labels.get(profile_id, {}).items() if label >= minimum_label}
        if relevant:
            rows.append(
                (precision_at_k(ranked, relevant, k), recall_at_k(ranked, relevant, k), f1_at_k(ranked, relevant, k))
            )
    if not rows:
        return {"profiles": 0, "precision": 0.0, "recall": 0.0, "f1": 0.0}
    count = len(rows)
    return {
        "profiles": count,
        "precision": sum(r[0] for r in rows) / count,
        "recall": sum(r[1] for r in rows) / count,
        "f1": sum(r[2] for r in rows) / count,
    }
