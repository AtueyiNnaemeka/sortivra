# Algorithm analysis

One data structure or algorithm per function (PRD section 6). N = jobs, M = jobs in the candidate pool, K <= 50, S = skills per profile.

| # | Function | Structure | Time | Why it wins here | Code |
| --- | --- | --- | --- | --- | --- |
| F1 | Job by ID | hash map | O(1) avg | IDs are never range-searched | `dsa/hash_index.py` |
| F2 | Skill aliases | hash map | O(1) per token | exact lookups; no fuzzy matching needed | `domain/skills.py` |
| F3 | Matched / missing skills | hash set | O(min(a,b)) | no duplicates; O(1) membership | `dsa/hash_index.py` |
| F4 | Candidate retrieval | inverted index + overlap counter | O(sum of df) | touches only jobs sharing a skill | `dsa/inverted_index.py` |
| F5 | Best K | bounded min-heap | O(M log K), O(K) space | never sorts M items; streams | `dsa/top_k_heap.py` |
| F6 | Display order | heap extraction | O(K log K) | reuses F5 | `dsa/top_k_heap.py` |
| F7 | Autocomplete | sorted array + iterative binary search | O(log N + R) | contiguous, cache friendly | `dsa/binary_search.py` |
| F8 | Salary range filter | AVL tree | O(log N) insert, O(log N + R) range | strict balance, worst case O(log N) | `dsa/avl_tree.py` |
| F9 | Facet filters / counts | hash map of hash sets | O(1) lookup | exact categorical match | `dsa/facet_index.py` |
| F10 | Semantic similarity | one matrix-vector product | O(M·D) | vectors pre-normalised | `ai/similarity.py` |
| F11 | Duplicate detection | hash set of SHA-256 | O(1) per record | avoids O(N²) | `infrastructure/ingestion/dedupe.py` |
| F12 | Ingestion order | deque FIFO | O(1) | `list.pop(0)` is O(N) | `infrastructure/ingestion/queue.py` |
| F13 | Profile embedding cache | hash map | O(1) | exact key repeats | `application/cache.py` |

Baselines (linear scan, recursive binary search, bubble / insertion / merge / quick / heap sort) live only in
`evaluation/baselines/`. A test fails if production code imports them.

## Measured results (full 35,404-job set, seed 42, 5 repetitions)

Machine: Python 3.15.2, macOS x86_64. Reproduce with `python scripts/run_benchmarks.py`; every row is in `docs/evaluation-report.md`.

| Comparison | Baseline | Optimised | Output identical |
| --- | --- | --- | --- |
| Retrieval per query (median) | linear scan 26.1 ms, 145,156 comparisons | inverted index 0.72 ms, 5,857 postings | yes |
| Top-10 of 9,669 scored jobs | merge sort 109 ms, quick sort 50 ms, heap sort 83 ms | bounded heap 2.7 ms | yes |
| Autocomplete (200 lookups) | recursive 0.88 ms | iterative 0.50 ms (14 comparisons per lookup) | yes |
| End-to-end recommendation | median 91 ms, p95 200 ms | median 38 ms, p95 112 ms (target < 300 ms) | yes |

Bubble and insertion sort run only up to 2,000 scored jobs (they are quadratic); larger sizes are recorded as skipped.
Timings depend on the machine; the comparison counts do not.
