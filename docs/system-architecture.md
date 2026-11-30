# System architecture

A modular monolith: React frontend (in progress) -> FastAPI -> application services -> DSA engine -> SQL repository.

```
client --HTTP--> api/ (validation, error envelope, rate limit)
                   |
                   v
            application/orchestrator  --embed--> ai/ (CV parser, embeddings, cosine)
                   |
        +----------+-----------+
        v                      v
   dsa/ (inverted index,   infrastructure/repositories (SQLAlchemy)
   facets, AVL, heap,       jobs, embeddings, runs, profiles, benchmarks
   binary search)                ^
                                 |
              infrastructure/ingestion (FIFO queue -> clean -> dedupe -> embed -> persist)
              evaluation/ (benchmarks, baselines, quality metrics)  [never on the request path]
```

## Online request (POST /api/v1/recommendations)
1. Pydantic validates the profile; skills are normalised through the alias hash map into a hash set.
2. The candidate embedding comes from the cache or the embedding adapter (only when job vectors exist).
3. The inverted index returns `{job ordinal: shared-skill count}`; facet indexes and the AVL tree intersect filters.
4. Each pooled job gets five component scores (`application/scoring.py`, weights frozen in `backend/config/scoring_v1.json`).
5. A bounded min-heap keeps the best K; extraction gives display order. Ties break by ascending `job_id`.
6. The explanation (matched / missing skills, breakdown) is built from the same numbers; the run is persisted.
7. The response carries stage timings (`embed`, `retrieve`, `score`, `topk`, `assemble`, `total`).

## Start-up
Indexes are rebuilt from the database in a background thread (they are never the only copy of the data).
Until the build finishes every route answers `503 INDEX_NOT_READY`.

## Semantic scoring
Optional. Job vectors are generated offline (`scripts/bootstrap.py --embed`) and stored as float32 bytes.
The API enables semantic scoring only when `sentence-transformers` is installed and every job has a vector;
otherwise the 0.20 semantic weight moves to the skill component (PRD section 9) and `/health` reports `semantic_enabled: false`.

## Persistence
SQLite by default (`./sortivra.db`), PostgreSQL via `DATABASE_URL`. Schema: SQLAlchemy models, Alembic migration `0001`.
