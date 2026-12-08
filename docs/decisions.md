# Decisions

## 2026-11-16: equal-score ordering

The supplied PRD contains the Section 9.1 heading but no tie-breaking text. Per Section 18.1, equal total scores are ordered by ascending `job_id`. This keeps output deterministic without adding a ranking algorithm or feature.

## 2026-11-16: external data and models

VietJobs and the Sentence-Transformers model are not bundled. The repository provides the required ingestion and model adapter; the data licence audit, full ingestion, performance results, and evaluation report are completed only after their approved download.

## 2026-11-24: backend completion (review of Codex output)

Defects found and fixed, then the decisions taken where the PRD is silent (Section 18.1 rule 2).

**Fixed defects**
- `main.py` read a non-existent `demo_jobs.json`, so the API served zero jobs. Indexes are now rebuilt at start-up from the database (PRD 5.3) in a background thread; every route returns `503 INDEX_NOT_READY` until the build ends.
- Error bodies did not match PRD 10.3 (`request_id` was nested; `HTTPException` bypassed the envelope; the rate limiter was never wired). All errors now use `{"error": {...}, "request_id"}` and `X-Request-ID` is returned.
- Skills were case-inconsistent (`py` mapped to `Python`, a typed `python` stayed lower-case), so aliased and typed skills never matched. All skills are now case-folded canonical keys; output shows lower-case names, as in the PRD 10.2 example.
- Autocomplete binary search ran on case-sensitively sorted titles while comparing case-folded values, and copied the whole tail of the array per query (O(N)). The arrays are sorted by case-folded key and `prefix_suggest` walks indexes (O(log N + R)).
- Salaries were stored in millions of VND and 10,455 rows with `0.0` were treated as real salaries. Salaries are stored in VND and zero means "not stated".
- CV skill extraction only recognised the 14 alias-dictionary entries; it now matches 1 to 4-word n-grams against the job-skill vocabulary (skills present in at least 3 jobs) using hash-set lookups.
- Scoring recomputed the skill intersection and re-tokenised each job title per request. It now reuses the F4 overlap counter and precomputed title token sets; the optimised pipeline measures median 38 ms and p95 112 ms on the full 35,404-job set (see docs/evaluation-report.md).
- No tests, evaluation module, Alembic, Docker, CI, embeddings persistence, run persistence or candidate profile storage existed; all added.

**Decisions**
- Tie-break (Section 9.1 has no text): equal totals order by ascending `job_id`. Jobs are sorted by `job_id` before indexing, so ordinal order equals ID order and the heap key `(total, -ordinal)` is deterministic.
- Unknown candidate experience gives X = 0.5 (neutral), consistent with the other missing-data rules.
- Retrieval needs at least one shared skill (F4). A profile with target roles only therefore returns an empty pool; no second retrieval structure was added (Section 6 rule).
- Salary filter: a job matches when its `salary_min` lies in `[salary_min, salary_max]` (AVL range, F8). Jobs without a salary never match an active salary filter. There is no experience filter because the API contract (Section 10.1) has none.
- Location facet holds city names split from `"city, city, Country"`; the country is dropped.
- Embeddings are stored as little-endian float32 bytes (`LargeBinary`) instead of `REAL[]` so SQLite and PostgreSQL share one schema and 35k x 384 vectors stay compact. Revisit only if pgvector is adopted.
- `benchmark_runs.run_id` identifies a whole benchmark batch; each row has its own `row_id`. Rows for skipped algorithms keep null timings and a `note`.
- Rate limit (60/min/IP) applies to recommendations, CV parsing, profile and benchmark calls. Autocomplete endpoints are exempt, otherwise normal typing would hit the limit. `POST /benchmarks` with a missing or wrong token returns 404 to hide the endpoint; an empty `ADMIN_TOKEN` disables it.
- Bubble and insertion sort are skipped above 2,000 scored jobs (2,000 elements is already about 4 million comparisons per repetition) and the skip is recorded in the result row.
- Content duplicates are rejected at ingestion with reason `duplicate content`, and logged to `data/rejected/rejected.csv`.
- `GET /jobs/{id}?run_id=` additionally returns the stored breakdown of that run (PRD 4.1 step 7).
- Relevance labels are never auto-generated. `scripts/build_relevance_set.py` writes a worksheet; Precision/Recall/F1 stay "pending" until a human labels it.

## 2026-11-29: final backend pass

- Role-only profiles (target roles, no skills) used to return nothing. They now retrieve through a second instance of the F4 inverted index built over job-title tokens; every job then has skill overlap 0 and ranks by role fit, experience, location and (if enabled) semantic similarity. The skill-based path is unchanged when skills are present.
- `summary` (optional, 1,000 characters) is accepted on the profile and used only as extra text for the profile embedding (PRD 4.1 step 3 shows the field; the API contract did not list it).
- CV upload guards: 5 MB limit, first 30 PDF pages, 200,000 characters of text, and DOCX files that unpack to more than 50 MB are refused.
- `FRONTEND_ORIGIN` accepts a comma-separated list; `/` redirects to `/docs`.
- The embedding text for jobs is title + skills + first 200 description characters (was 1,000) to speed up CPU embedding; shipped sample vectors match this text.
- Shipped sample embeddings (`data/sample/sample_dev.embeddings.npz`, float16) are loaded only for jobs whose text fingerprint still matches.
- `docs/openapi.json` is the contract for generating frontend types (`make openapi`).

## 2026-11-29: tech coverage, labelled relevance set
- The demo sample now keeps up to 800 tech jobs (AI, data, software, DevOps titles) before stratifying the rest, so roles such as
  AI Engineer, Data Engineer and Data Scientist return real results. All 4,990 sample jobs ship with vectors.
- Relevance set grew to 23 profiles (P21 to P23: AI Engineer, Data Engineer, Data Scientist) and is fully labelled; see the labelling
  record in docs/relevance-rubric.md for who labelled what.
- Fixed a quadratic slowdown in `load_precomputed`: indexing an npz member inside a loop re-decompresses it each time.


## 2026-11-30: frontend "The Living Index"

- **React 18 + R3F 8 + drei 9.** The PRD fixes React 18; `@react-three/fiber` 9 requires React 19, so the v8 line is used.
- **3D only on the landing and matching screens.** Everything a user reads or operates is HTML/CSS (PRD 4 and 12).
  The WebGL scene is mounted once at the app root so moving landing -> matching keeps the same context.
- **The matching animation is driven by the real response.** `pool_size / jobs_indexed` sets how many points stay;
  each stage's on-screen time is a fixed beat plus a share proportional to its measured `timings_ms`, and the real
  milliseconds are printed beside each stage. The server answers in tens of ms, so real-time playback would be invisible.
- **Measured, not assumed (Intel Iris Plus 640, 1440x900, Chrome).** Point count barely mattered (5k vs 35k, same fps);
  the limit is fill rate. At pixel ratio 1.0 the podium ran ~42 fps, at 0.75 a steady 60, so `PerformanceMonitor`
  may take one step below the [1, 1.75] range. The point field is flagged `transparent` so the glass cards' transmission
  pre-pass does not redraw 35k points. `backdrop-filter` is not used over the canvas (it re-blurs every frame).
- **Fallbacks.** `prefers-reduced-motion` and missing/lost WebGL render a still SVG field and an HTML podium; phones get
  5k points and no transmission material.


## 2026-11-30: English / Vietnamese interface

- **Library:** i18next + react-i18next with a small custom language detector (no extra dependency). Namespaces are loaded
  lazily per route; English is the fallback and the source of the TypeScript key types, so a misspelled key does not compile.
- **Precedence:** `?lang=` URL parameter, then `localStorage["sortivra.lang"]`, then `navigator.language` (Vietnamese if it starts
  with "vi"), then English. Nothing renders until the language and the opening route's namespaces are loaded, so there is no flash of the wrong language.
- **Dataset labels are a dictionary, not translation.** Filters keep sending the original dataset value; only the label changes
  (`src/i18n/dataLabels.ts`). Vietnamese place names without an entry are shown without diacritics in English ("Bac Ninh") and
  title-cased in Vietnamese; the unmapped list is in `docs/i18n-data-values.md`.
- **Ad text is never machine-translated.** It is shown as written with the correct `lang` attribute and a small
  "Original ad in Vietnamese" tag when it differs from the interface language.
- **Body font in Vietnamese.** DM Sans on Google Fonts ships only `latin` and `latin-ext`, which lacks the Vietnamese
  letters U+1EA0-1EF1 (ạ ả ấ ậ ẹ ế ệ ị ọ ố ộ ợ ụ ứ ự …). Rather than let them fall back glyph by glyph to a system font, Vietnamese
  uses **Be Vietnam Pro** for body text (designed for Vietnamese, close to DM Sans). English keeps DM Sans. Bricolage Grotesque
  (headings) has a Vietnamese subset. This is a deviation from "DM Sans for body"; it is one CSS rule (`tokens.css`) to revert.
- **Companies are blank in the dataset (100% of 35,404 jobs).** Cards no longer print "Company not named in the ad" on every
  result; the job detail states it once. Fake company names were rejected: it would present invented data as real.
- **Accessibility fixes found while adding axe to every route:** muted text was 4.19:1 on the tinted surface (WCAG AA needs 4.5);
  `--text-muted` is now darker. The `<link>` tag in a translation was dropped by the Trans parser (HTML void element): renamed.

### Decision: "Translate this ad" (built, option A: self-hosted model)

Ad text is still never translated automatically. In an English interface each Vietnamese ad section gets a **Translate to English** button.

| Option considered | Cost / privacy | Quality | Verdict |
| --- | --- | --- | --- |
| **Self-hosted open model** (`opus-mt-vi-en` via CTranslate2, CPU) | free; text never leaves the machine; works offline | decent for plain ads, weaker on slang and names | **chosen** |
| Google Cloud Translation API | pay per character; text goes to Google | good | rejected: key + cost + third party |
| An LLM API | pay per token; text goes to the provider | best | rejected: key + cost + third party |

How it is built:
- `POST /api/v1/translate {job_id, field: "description" | "requirements"}`. It takes a stored job id, never free text, so it cannot be used as a general translator.
  Rate-limited like the other write endpoints. Error `TRANSLATION_UNAVAILABLE` (503) when the optional packages or the model are missing.
- `backend/src/sortivra/ai/translator.py`: lazy load (start-up unchanged), line and bullet structure kept, long lines cut at sentence ends,
  English-only parentheticals such as "(SQL, Python, Spark)" kept verbatim (the model drops or mangles them), LRU cache of 512 results.
  Optional extra `backend[translate]` (ctranslate2 + sentencepiece; no PyTorch). The 140 MB model is fetched into `data/models/` on first use.
- Frontend `AdText`: the original is always shown first; the button appears only when the interface is English, the ad is Vietnamese and
  `/health` says `translation_available`. The result is labelled "Machine-translated to English" with a "can contain mistakes" note and a
  show-original toggle; `lang="en"` is set on the translated text. The result stays in the query cache, so reopening an ad is instant.
- Measured on this machine (Intel Mac, CPU): about 5-10 s for the first translation after a restart (model load), then about 1 s per section; cached 50 ms.
- Known weaknesses of the small model: some skill names are mistranslated ("Javascript" came out as "Spats"/"Sprague" in tests), grammar can
  be stilted. It is a gist tool; the original remains the source of truth and is one click away.
- The scoring and ranking code is untouched; only a new endpoint, a health field and a settings pair were added to the backend.

## Graduate mode and "What to learn next" (story: fresh graduates)

- **Entry level** (`domain/levels.py`): an ad counts as open to graduates when it asks for at most 1 year, is an internship, or its
  title says intern / fresher / junior / graduate / thực tập / mới tốt nghiệp. Ads with no stated requirement are *not* counted:
  unknown is not the same as open. 12,785 of 35,404 ads qualify. Built once into the F9 facet index as `level=entry`, so the
  filter is a hash-set intersection like every other facet. Cards and the job detail show an "Open to graduates" badge.
- **What to learn next** (`MatchingOrchestrator.learn_next`): over the same filtered pool as the ranking, count for each missing
  skill the jobs that list it (demand) and the jobs where it is the only missing learnable skill (unlocks); a bounded Top-K heap
  (F5) returns the top 5. About 5 ms on the full index; reported as `timings_ms.learn`. Scoring and ranking are unchanged.
- **Traits are not skills.** About half the dataset's "skills" are personality traits or vague soft-skill phrases
  (trung thực = honest, cẩn thận = careful, "chịu được áp lực" = handles pressure, a dozen spellings of "good communication").
  They are excluded from suggestions via `backend/config/not_learnable.json` (substring markers + exact phrases, hand-checked
  against the 200 most frequent skills). Review it: it is a judgement call, kept in config so it can be changed without code.
- In the English UI, the most frequent Vietnamese skill names get English labels (`SKILL` in `frontend/src/i18n/dataLabels.ts`,
  e.g. tiếng anh → English); tool names show as written.
- English UI, everything in English (2026-12-07): ~38k distinct Vietnamese skill names and ~16k Vietnamese job titles had no
  English label. `scripts/build_display_labels.py` translates them ONCE, offline, with the same local opus-mt model as
  "Translate this ad" (framed as "Ứng viên cần có kỹ năng: …" / "Vị trí: …" so the model returns noun phrases, sentence-like
  outputs rejected). The API attaches only the labels a response shows (`labels_en`, ~1 KB). Display only: matching, filters
  and scoring still use the original values. Curated labels win; a machine label shows the Vietnamese original on hover.
  The Vietnamese UI shows the data as written (the dataset is Vietnamese; English titles such as "Data Engineer" are how
  Vietnamese ads are written, so they are not translated back).
- Insights moved out of the header nav after tester feedback ("why would a job seeker need this?"). It stays in the footer
  ("Speed & algorithms"), because it is the evidence for the data-structures marking.

## 2026-12-08: landing page as a product page

- The landing page explains the product to a job seeker: who it is for, the gap it closes (ranked fit, reasons, what to
  learn next), how it works, real numbers from the live index (jobs, entry-level jobs, industries, top cities) and an FAQ.
  The data-structure cards and benchmark link were removed from it; the algorithms live in the README, docs and the
  final deck (speed and algorithm slides are required there).
- Photos are free Unsplash-licensed images, cropped to WebP (about 200 KB in total); credits in
  `frontend/public/img/landing/CREDITS.md`.
- No "trusted by" logo wall. No employer has used or endorsed Sortivra, and the dataset has no company names, so a wall
  of Amazon/Meta logos would be a false claim (and trademark misuse). Real partner or tester quotes can replace it later.

## 2026-12-08: shortlist tools and city matching

- **City matching (approved scoring change).** The location score used plain text containment, so "Hồ Chí Minh" missed
  "TP.HCM" and a Hanoi search scored Hà Đông, Cầu Giấy or Quận 7 ads as elsewhere (about 2,000 ads give only a district).
  Profile cities and job locations now both go through `canonical_city`, and districts and towns of Hà Nội and Hồ Chí
  Minh (plus Vinh, Nha Trang, Biên Hòa, Đà Lạt, Buôn Ma Thuột) also count as their city, in the filter facet and in
  the score. Weights and the DSA engine are unchanged. Evaluation metrics moved by under 0.01 (see the report).
- **Course links** search Coursera by the skill's English name ("tiếng anh" -> "English"); no API, no tracking, opens in
  a new tab. Coursera was chosen because most of its courses can be audited free and its search accepts plain names.
- **Export** is client-side only: "Copy list" writes numbered text with job links; "Save as PDF" is the browser's print
  dialog with print rules that keep just the shortlist. No server endpoint, nothing stored.
- **Match feedback** stores one anonymous vote per (run, job) and only for results that were really shown in that run
  (checked against `recommendation_items`), so the useful-rate cannot be padded with arbitrary job IDs. Votes carry
  rank and score so the report can show usefulness by rank band. The e2e test intercepts the vote so test runs never
  add to the real numbers.
