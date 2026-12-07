"""Online matching path: index retrieval, scoring, bounded Top-K, and explanation (PRD 5.2)."""

from __future__ import annotations

from dataclasses import dataclass
from time import perf_counter
from uuid import uuid4

import numpy as np
from sortivra.ai.embeddings import EmbeddingAdapter, profile_text
from sortivra.ai.similarity import cosine_similarity, normalise_rows
from sortivra.application.cache import ProfileEmbeddingCache
from sortivra.application.explain import explain
from sortivra.application.scoring import ScoreComponents, features_for, score, tokens
from sortivra.domain.levels import is_entry_level
from sortivra.domain.models import CandidateProfile, Filters, Job
from sortivra.domain.skills import LearnableSkills
from sortivra.dsa.avl_tree import AVLTree
from sortivra.dsa.binary_search import prefix_suggest
from sortivra.dsa.facet_index import FacetIndex
from sortivra.dsa.hash_index import JobHashIndex
from sortivra.dsa.inverted_index import InvertedIndex
from sortivra.dsa.top_k_heap import TopKHeap

FACETS = ("category", "location", "work_mode", "employment_type")


def cities_of(location: str | None) -> list[str]:
    """Split "hà nội, hồ chí minh, Việt Nam" into city facet values in O(n) time and space."""
    parts = [part.strip() for part in (location or "").split(",") if part.strip()]
    return parts[:-1] if len(parts) > 1 else parts


@dataclass
class RuntimeIndexes:
    jobs: list[Job]
    by_id: JobHashIndex
    inverted: InvertedIndex
    facets: FacetIndex
    salaries: AVLTree[int]
    title_keys: list[str]
    titles: list[str]
    skill_keys: list[str]
    skill_canonical: list[str]
    title_tokens: list[frozenset[str]]
    skill_counts: dict[str, int]
    title_index: InvertedIndex
    embeddings: np.ndarray | None = None
    version: str = "runtime"

    @classmethod
    def build(
        cls,
        jobs: list[Job],
        embeddings: np.ndarray | None = None,
        aliases: dict[str, str] | None = None,
        version: str = "runtime",
    ) -> RuntimeIndexes:
        """Build every index in O(total skill occurrences + n log n) time and O(n + s) space."""
        jobs = sorted(jobs, key=lambda job: job.job_id)  # ordinal order == job_id order => deterministic ties
        by_id, inverted, facets, salaries = JobHashIndex(), InvertedIndex(), FacetIndex(), AVLTree()
        title_index = InvertedIndex()  # same F4 structure over title tokens; used only for role-only profiles
        counts: dict[str, int] = {}
        for ordinal, job in enumerate(jobs):
            by_id.add(job)
            inverted.add(ordinal, job.skills)
            title_index.add(ordinal, tokens(job.title))
            for skill in job.skills:
                counts[skill] = counts.get(skill, 0) + 1
            facets.add("category", job.category, ordinal)
            facets.add("work_mode", job.work_mode, ordinal)
            facets.add("employment_type", job.employment_type, ordinal)
            for city in cities_of(job.location):
                facets.add("location", city, ordinal)
            if is_entry_level(job):
                facets.add("level", "entry", ordinal)
            if job.salary_min is not None:
                salaries.insert((job.salary_min, ordinal), ordinal)
        titles = {job.title.casefold(): job.title for job in jobs}
        title_keys = sorted(titles)
        suggest: dict[str, str] = {skill: skill for skill, df in counts.items() if df >= 2}
        for alias, canonical in (aliases or {}).items():
            suggest[alias.casefold()] = canonical.casefold()
        skill_keys = sorted(suggest)
        matrix = normalise_rows(embeddings.astype(np.float32)) if embeddings is not None else None
        return cls(
            jobs,
            by_id,
            inverted,
            facets,
            salaries,
            title_keys,
            [titles[key] for key in title_keys],
            skill_keys,
            [suggest[key] for key in skill_keys],
            [tokens(job.title) for job in jobs],
            counts,
            title_index,
            matrix,
            version,
        )


class MatchingOrchestrator:
    def __init__(
        self,
        indexes: RuntimeIndexes,
        weights: dict[str, float],
        scoring_version: str,
        adapter: EmbeddingAdapter | None = None,
        cache: ProfileEmbeddingCache | None = None,
        learnable: LearnableSkills | None = None,
    ) -> None:
        self.indexes, self.weights, self.scoring_version = indexes, weights, scoring_version
        self.adapter, self.cache = adapter, cache or ProfileEmbeddingCache()
        self.learnable = learnable or LearnableSkills()
        # per job, only the skills worth studying: computed once so learn_next never re-checks traits per request
        self.learnable_skills = [frozenset(filter(self.learnable, job.skills)) for job in indexes.jobs]

    @property
    def semantic_enabled(self) -> bool:
        return self.adapter is not None and self.indexes.embeddings is not None

    def recommend(self, profile: CandidateProfile, k: int, filters: Filters) -> dict[str, object]:
        """Produce Top-K in O(sum(df) + m*(d) + m log K) time and O(m + K) space for m pooled jobs."""
        started = perf_counter()
        embed_ms, vector = self._embed(profile)
        mark = perf_counter()
        if profile.skills:
            overlaps = self.indexes.inverted.retrieve(profile.skills)
        else:  # role-only profile: retrieve by shared title tokens; skill overlap is 0 for every job
            role_tokens = frozenset(token for role in profile.target_roles for token in tokens(role))
            overlaps = dict.fromkeys(self.indexes.title_index.retrieve(role_tokens), 0)
        pool = self._apply_filters(set(overlaps), filters)
        retrieve_ms = (perf_counter() - mark) * 1000
        mark = perf_counter()
        semantic: dict[int, float] = {}
        if vector is not None and pool and self.indexes.embeddings is not None:
            ordinals = np.fromiter(pool, dtype=np.int64, count=len(pool))
            semantic = dict(
                zip(
                    ordinals.tolist(),
                    cosine_similarity(vector, self.indexes.embeddings[ordinals]).tolist(),
                    strict=True,
                )
            )
        features, jobs, title_tokens = features_for(profile), self.indexes.jobs, self.indexes.title_tokens
        heap: TopKHeap[tuple[Job, ScoreComponents]] = TopKHeap(k)
        for ordinal in pool:
            job = jobs[ordinal]
            components = score(
                features, job, overlaps[ordinal], title_tokens[ordinal], semantic.get(ordinal), self.weights
            )
            heap.offer((components.total, -ordinal), (job, components))  # lower ordinal (job_id) wins ties
        score_ms = (perf_counter() - mark) * 1000
        mark = perf_counter()
        ranked = heap.extract_descending()
        topk_ms = (perf_counter() - mark) * 1000
        mark = perf_counter()
        results = [explain(rank, profile, job, comps) for rank, (job, comps) in enumerate(ranked, 1)]
        assemble_ms = (perf_counter() - mark) * 1000
        mark = perf_counter()
        learn_next = self.learn_next(profile, pool) if profile.skills else []
        learn_ms = (perf_counter() - mark) * 1000
        return {
            "run_id": str(uuid4()),
            "scoring_version": self.scoring_version,
            "index_version": self.indexes.version,
            "pool_size": len(pool),
            "returned": len(results),
            "timings_ms": {
                "embed": round(embed_ms, 3),
                "retrieve": round(retrieve_ms, 3),
                "score": round(score_ms, 3),
                "topk": round(topk_ms, 3),
                "assemble": round(assemble_ms, 3),
                "learn": round(learn_ms, 3),
                "total": round((perf_counter() - started) * 1000, 3),
            },
            "results": results,
            "learn_next": learn_next,
        }

    def learn_next(self, profile: CandidateProfile, pool: set[int], limit: int = 5) -> list[dict[str, object]]:
        """Rank the skills the candidate lacks by how many pooled jobs ask for them (PRD 'skill gap' insight).

        Personality traits and vague soft-skill phrases ("honest", "good communication") are skipped: they appear in
        the data as skills but are not something to study. One pass over the pool counts, per missing skill, the
        jobs that list it ("demand") and the jobs where it is the ONLY missing learnable skill ("unlocks": learning
        it makes that ad a full skill match). A bounded Top-K heap picks the best `limit`.
        O(m*s + u log limit) time, O(u) space (m pooled jobs, s skills per job, u distinct skills).
        """
        demand: dict[str, int] = {}
        unlocks: dict[str, int] = {}
        have, learnable_skills = profile.skills, self.learnable_skills
        for ordinal in pool:
            gaps = learnable_skills[ordinal] - have  # traits are not gaps
            for skill in gaps:
                demand[skill] = demand.get(skill, 0) + 1
            if len(gaps) == 1:
                (only,) = gaps
                unlocks[only] = unlocks.get(only, 0) + 1
        alphabetical = {skill: position for position, skill in enumerate(sorted(demand))}
        heap: TopKHeap[str] = TopKHeap(limit)
        for skill, count in demand.items():  # ties: more unlocks first, then alphabetical (deterministic)
            heap.offer((count, unlocks.get(skill, 0), -alphabetical[skill]), skill)
        return [
            {"skill": skill, "jobs": demand[skill], "unlocks": unlocks.get(skill, 0), "pool_size": len(pool)}
            for skill in heap.extract_descending()
        ]

    def _embed(self, profile: CandidateProfile) -> tuple[float, tuple[float, ...] | None]:
        if not self.semantic_enabled or not profile_text(profile):
            return 0.0, None
        start = perf_counter()
        key = (profile.candidate_id or "", profile.profile_version)
        vector = self.cache.get(*key) if profile.candidate_id else None
        if vector is None:
            assert self.adapter is not None
            vector = self.adapter.encode([profile_text(profile)])[0]
            if profile.candidate_id:
                self.cache.put(*key, vector)
        return (perf_counter() - start) * 1000, vector

    def _apply_filters(self, pool: set[int], filters: Filters) -> set[int]:
        for facet, requested in zip(
            FACETS, (filters.category, filters.location, filters.work_mode, filters.employment_type), strict=True
        ):
            if requested:
                pool.intersection_update(self.indexes.facets.match(facet, requested))
        if filters.salary_min is not None or filters.salary_max is not None:
            pool.intersection_update(self.indexes.salaries.range(filters.salary_min, filters.salary_max))
        if filters.entry_level:
            pool.intersection_update(self.indexes.facets.match("level", frozenset({"entry"})))
        return pool

    def skill_suggestions(self, query: str, limit: int) -> list[tuple[str, str]]:
        """Autocomplete skills via F7; returns (canonical, matched key) in O(log n + r) time."""
        found: dict[str, str] = {}
        for index in prefix_suggest(self.indexes.skill_keys, query, limit * 3):
            found.setdefault(self.indexes.skill_canonical[index], self.indexes.skill_keys[index])
        ranked = sorted(found.items(), key=lambda item: -self.indexes.skill_counts.get(item[0], 0))
        return ranked[:limit]

    def title_suggestions(self, query: str, limit: int) -> list[str]:
        """Autocomplete job titles via F7 in O(log n + r) time."""
        return [self.indexes.titles[i] for i in prefix_suggest(self.indexes.title_keys, query, limit)]
