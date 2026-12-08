# Evaluation report

Scoring `v1.0`, weights {'skill': 0.45, 'semantic': 0.2, 'experience': 0.15, 'role': 0.1, 'location': 0.1}, dataset 35404 jobs, seed 42.

## Recommendation quality (PRD 13.3)

Semantic off (the configuration the labels were collected for).

| Variant | Profiles | Precision@10 | Recall@10 | F1@10 |
| --- | ---: | ---: | ---: | ---: |
| skill-only, strict (label 2) | 19 | 0.268 | 0.762 | 0.332 |
| skill-only, lenient (labels 1-2) | 23 | 0.452 | 0.675 | 0.469 |

Semantic on vs off: see Ablation.

## Ablation: semantic on vs off (PRD 13.4)

Same labelled profiles, same index; only the semantic component changes. Jobs a human never labelled count as
not relevant, which favours the variant the labels were collected for (semantic off); `labelled` shows how much
of each Top-10 was judged.

| Variant | Precision@10 strict | Precision@10 lenient | Recall@10 lenient | F1@10 lenient | labelled |
| --- | ---: | ---: | ---: | ---: | ---: |
| semantic off (skill weight 0.65) | 0.268 | 0.452 | 0.675 | 0.469 | 97% |
| semantic on (weights as configured) | 0.289 | 0.461 | 0.732 | 0.485 | 91% |

Mean Top-10 overlap between the two variants: 0.75.

Reading: semantic scoring improves every metric slightly even though part of its Top-10 was never labelled and
counts against it, so the true gain is at least this large. The sample is small (19-23 labelled profiles), so
treat the size of the gain as indicative, not statistically established. Semantic scoring re-scores the pool the
lexical indexes retrieve; it does not by itself retrieve ads that share no skill or title word with the profile.

Since 2026-12-08 the location score uses canonical cities ("TP.HCM" = Hồ Chí Minh; a Hà Đông or Quận 7 ad
counts as its city). Metrics moved by under 0.01 and label coverage fell a few points: the new Top-10s include
district ads the labelling never saw, which count as not relevant until someone labels them.

## Weight sensitivity

Mean Top-10 overlap with the default ranking when one weight moves by ±0.05 (others renormalised), over 20 profiles. 1.0 means the ranking is unaffected.

| Weight | Mean overlap |
| --- | ---: |
| skill | 0.940 |
| semantic | 0.940 |
| experience | 0.905 |
| role | 0.922 |
| location | 0.843 |

Note: with semantic scoring off, the semantic weight is added to the skill weight, so the semantic row measures nearly the same shift as the skill row.

## Performance (PRD 13.2)

Run `f4b4a8c6-58b1-44c8-ae37-9a2c6f21698c`, seed 42, Python 3.15.2 on macOS-13.6.7-x86_64-i386-64bit-Mach-O (x86_64).

Per-query median / p95 in ms (pipeline and retrieval rows), `correct` = identical output to the baseline.

| Algorithm | N | reps | median ms | p95 ms | comparisons | examined | correct |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| index_build | 100 | 1 | 3.2511 | 3.2511 | None | 100 | None |
| linear_scan | 100 | 5 | 0.0583 | 0.0981 | 410 | 100 | True |
| inverted_index | 100 | 5 | 0.0022 | 0.0041 | 14 | 14 | True |
| heap_top_k | 100 | 5 | 0.0287 | 0.0308 | 97 | 29 | True |
| bubble_sort | 100 | 5 | 0.0884 | 0.0912 | 400 | 29 | True |
| insertion_sort | 100 | 5 | 0.0522 | 0.0528 | 264 | 29 | True |
| merge_sort | 100 | 5 | 0.0478 | 0.0503 | 108 | 29 | True |
| quick_sort | 100 | 5 | 0.0302 | 0.0308 | 109 | 29 | True |
| heap_sort | 100 | 5 | 0.0521 | 0.0531 | 196 | 29 | True |
| binary_search_iterative | 100 | 5 | 0.1648 | 0.1722 | 6 | 95 | True |
| binary_search_recursive | 100 | 5 | 0.3349 | 0.3352 | 6 | 95 | True |
| pipeline_baseline | 100 | 5 | 0.1743 | 0.2545 | None | None | True |
| pipeline_optimised | 100 | 5 | 0.2077 | 0.3046 | None | None | True |
| index_build | 500 | 1 | 16.6481 | 16.6481 | None | 500 | None |
| linear_scan | 500 | 5 | 0.4234 | 1.3722 | 2050 | 500 | True |
| inverted_index | 500 | 5 | 0.0132 | 0.0217 | 81 | 81 | True |
| heap_top_k | 500 | 5 | 0.1371 | 0.139 | 290 | 145 | True |
| bubble_sort | 500 | 5 | 3.921 | 5.1245 | 10404 | 145 | True |
| insertion_sort | 500 | 5 | 1.7663 | 2.228 | 6119 | 145 | True |
| merge_sort | 500 | 5 | 0.5878 | 0.6324 | 858 | 145 | True |
| quick_sort | 500 | 5 | 0.4045 | 1.6524 | 990 | 145 | True |
| heap_sort | 500 | 5 | 0.6603 | 1.6663 | 1639 | 145 | True |
| binary_search_iterative | 500 | 5 | 0.3351 | 0.368 | 8 | 429 | True |
| binary_search_recursive | 500 | 5 | 0.4378 | 0.6243 | 8 | 429 | True |
| pipeline_baseline | 500 | 5 | 2.2445 | 5.9051 | None | None | True |
| pipeline_optimised | 500 | 5 | 1.3144 | 5.3047 | None | None | True |
| index_build | 1000 | 1 | 50.3319 | 50.3319 | None | 1000 | None |
| linear_scan | 1000 | 5 | 1.3744 | 3.8478 | 4100 | 1000 | True |
| inverted_index | 1000 | 5 | 0.0211 | 0.0698 | 163 | 163 | True |
| heap_top_k | 1000 | 5 | 0.1783 | 0.5851 | 481 | 275 | True |
| bubble_sort | 1000 | 5 | 10.9868 | 16.0385 | 37375 | 275 | True |
| insertion_sort | 1000 | 5 | 6.3365 | 7.8587 | 20612 | 275 | True |
| merge_sort | 1000 | 5 | 1.0206 | 1.0974 | 1878 | 275 | True |
| quick_sort | 1000 | 5 | 0.7811 | 0.8085 | 2353 | 275 | True |
| heap_sort | 1000 | 5 | 1.5678 | 5.0261 | 3617 | 275 | True |
| binary_search_iterative | 1000 | 5 | 0.7659 | 0.9193 | 9 | 800 | True |
| binary_search_recursive | 1000 | 5 | 1.1593 | 2.4664 | 9 | 800 | True |
| pipeline_baseline | 1000 | 5 | 2.3616 | 3.954 | None | None | True |
| pipeline_optimised | 1000 | 5 | 1.3876 | 2.5087 | None | None | True |
| index_build | 5000 | 1 | 139.8821 | 139.8821 | None | 5000 | None |
| linear_scan | 5000 | 5 | 4.834 | 6.6609 | 20500 | 5000 | True |
| inverted_index | 5000 | 5 | 0.1139 | 0.1967 | 814 | 814 | True |
| heap_top_k | 5000 | 5 | 0.4611 | 0.4701 | 1653 | 1360 | True |
| bubble_sort | 5000 | 5 | 250.1941 | 391.5428 | 919464 | 1360 | True |
| insertion_sort | 5000 | 5 | 116.986 | 204.9825 | 483843 | 1360 | True |
| merge_sort | 5000 | 5 | 4.684 | 8.5968 | 12411 | 1360 | True |
| quick_sort | 5000 | 5 | 4.5754 | 6.9765 | 16583 | 1360 | True |
| heap_sort | 5000 | 5 | 7.0563 | 8.4879 | 24236 | 1360 | True |
| binary_search_iterative | 5000 | 5 | 0.3911 | 0.5648 | 11 | 3271 | True |
| binary_search_recursive | 5000 | 5 | 0.6608 | 0.7914 | 11 | 3271 | True |
| pipeline_baseline | 5000 | 5 | 11.1318 | 17.4531 | None | None | True |
| pipeline_optimised | 5000 | 5 | 5.071 | 9.2809 | None | None | True |
| index_build | 10000 | 1 | 213.1947 | 213.1947 | None | 10000 | None |
| linear_scan | 10000 | 5 | 8.54 | 10.8544 | 41000 | 10000 | True |
| inverted_index | 10000 | 5 | 0.171 | 0.3461 | 1642 | 1642 | True |
| heap_top_k | 10000 | 5 | 0.7658 | 0.7879 | 3049 | 2755 | True |
| bubble_sort | 10000 | 0 | None | None | None | 2755 | None |
| insertion_sort | 10000 | 0 | None | None | None | 2755 | None |
| merge_sort | 10000 | 5 | 10.0607 | 11.4606 | 28060 | 2755 | True |
| quick_sort | 10000 | 5 | 8.1592 | 9.1254 | 34743 | 2755 | True |
| heap_sort | 10000 | 5 | 14.0095 | 15.1844 | 54623 | 2755 | True |
| binary_search_iterative | 10000 | 5 | 0.347 | 0.3688 | 12 | 5890 | True |
| binary_search_recursive | 10000 | 5 | 0.8327 | 1.0275 | 12 | 5890 | True |
| pipeline_baseline | 10000 | 5 | 23.7195 | 38.177 | None | None | True |
| pipeline_optimised | 10000 | 5 | 10.295 | 17.649 | None | None | True |
| index_build | 25000 | 1 | 619.6255 | 619.6255 | None | 25000 | None |
| linear_scan | 25000 | 5 | 18.6238 | 24.3366 | 102500 | 25000 | True |
| inverted_index | 25000 | 5 | 0.4306 | 0.8506 | 4121 | 4121 | True |
| heap_top_k | 25000 | 5 | 2.0538 | 2.4036 | 7095 | 6796 | True |
| bubble_sort | 25000 | 0 | None | None | None | 6796 | None |
| insertion_sort | 25000 | 0 | None | None | None | 6796 | None |
| merge_sort | 25000 | 5 | 30.2638 | 30.6961 | 78010 | 6796 | True |
| quick_sort | 25000 | 5 | 28.3837 | 29.0027 | 102425 | 6796 | True |
| heap_sort | 25000 | 5 | 43.5778 | 49.1702 | 152457 | 6796 | True |
| binary_search_iterative | 25000 | 5 | 0.3667 | 0.4399 | 13 | 12529 | True |
| binary_search_recursive | 25000 | 5 | 0.7093 | 0.9361 | 13 | 12529 | True |
| pipeline_baseline | 25000 | 5 | 59.6153 | 92.0952 | None | None | True |
| pipeline_optimised | 25000 | 5 | 24.866 | 44.1563 | None | None | True |
| index_build | 35404 | 1 | 888.1197 | 888.1197 | None | 35404 | None |
| linear_scan | 35404 | 5 | 26.106 | 34.2494 | 145156 | 35404 | True |
| inverted_index | 35404 | 5 | 0.7158 | 1.2075 | 5857 | 5857 | True |
| heap_top_k | 35404 | 5 | 2.663 | 2.6944 | 9972 | 9669 | True |
| bubble_sort | 35404 | 0 | None | None | None | 9669 | None |
| insertion_sort | 35404 | 0 | None | None | None | 9669 | None |
| merge_sort | 35404 | 5 | 109.0901 | 125.9783 | 115968 | 9669 | True |
| quick_sort | 35404 | 5 | 50.1841 | 86.5277 | 144665 | 9669 | True |
| heap_sort | 35404 | 5 | 83.1559 | 90.052 | 226508 | 9669 | True |
| binary_search_iterative | 35404 | 5 | 0.4953 | 0.5448 | 14 | 16536 | True |
| binary_search_recursive | 35404 | 5 | 0.8828 | 0.9475 | 14 | 16536 | True |
| pipeline_baseline | 35404 | 5 | 90.5958 | 199.9543 | None | None | True |
| pipeline_optimised | 35404 | 5 | 37.8584 | 111.7608 | None | None | True |

* skipped: M=2755 exceeds quadratic cap 2000
* skipped: M=6796 exceeds quadratic cap 2000
* skipped: M=9669 exceeds quadratic cap 2000
