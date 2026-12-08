# Sortivra

**AI-powered job discovery with transparent Top-K ranking.**
Describe yourself (skills, experience, target roles, city) or upload a CV, and Sortivra returns the best-matching jobs
from ~35,000 Vietnamese job ads, with a score you can audit: matched skills, missing skills and a five-component breakdown.

Built for COMP50065 Data Structures & Algorithms. The assessed core is a hand-written DSA engine
(inverted index, bounded min-heap, AVL tree, binary search, hash maps/sets, FIFO queue); the AI module supports it and never replaces it.

> **Status:** complete and tested end to end: React frontend ("The Living Index", a 3D landing and matching view),
> REST API, DSA engine, ingestion, benchmarks and evaluation.

## Features
- Ranked Top-K recommendations with explanations (`total = 0.45·skill + 0.20·semantic + 0.15·experience + 0.10·role + 0.10·location`)
- CV upload (PDF, DOCX, TXT) with skill extraction; skill and job-title autocomplete (aliases such as `js` -> `javascript`)
- Filters: category, city, work mode, employment type, salary range. Cities are canonical in both the filter and the
  location score ("TP.HCM" = Hồ Chí Minh; a Hà Đông or Quận 7 ad counts as its city)
- "What to learn next": missing skills ranked by how many matching jobs ask for them, each with a course search link
- Copy the shortlist as text (with links) or save it as a clean PDF; save jobs in the browser
- "Useful match?" votes on every result, anonymous and one per run and job; `GET /api/v1/feedback/summary` gives the
  share rated useful, overall and by rank band (for the evaluation report)
- Benchmark suite comparing every DSA choice with its classic baseline, with correctness checks
- Optional multilingual semantic similarity (Sentence-Transformers)
- No accounts, no tracking: a profile is stored only if the user ticks consent; match votes carry no profile or identity

## Live deployment

The API runs on Google Cloud Run and the site on Cloudflare Pages; [docs/deployment.md](docs/deployment.md) has the
exact commands, the free-tier limits it relies on and the trade-offs (cold start, temporary visitor data).

## Quick start (5 minutes, any laptop)

Requirements: **Python 3.11 or 3.12**, **Node 18+** and `git`. No database server, no Docker, no dataset download.

```bash
git clone https://github.com/AtueyiNnaemeka/sortivra.git
cd sortivra

python3 -m venv .venv
source .venv/bin/activate            # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -e "backend[test]"

python scripts/bootstrap.py          # creates sortivra.db and loads the bundled 5,000-job sample (~20 s)
cd backend
uvicorn sortivra.main:create_app --factory --port 8000
```

In a second terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev                          # http://localhost:5173
```

Open **http://localhost:5173**. The API docs are at **http://localhost:8000/docs**. Start-up takes a few seconds while the
indexes build (routes answer `503 INDEX_NOT_READY` until then, and the site shows "Search is starting up").
For the Insights page, run `python scripts/run_benchmarks.py` once (about a minute) to fill the benchmark tables.

`make install`, `make setup` and `make run` do the same on macOS/Linux.

### Demo script (3 minutes, in the browser)

1. **Landing** (`/`): the product page (who it is for, the gap it closes, how it works, live job counts, FAQ) over the 3D field of about 35,000 points.
2. **Find my matches**: drop a CV or type skills (autocomplete after two letters, comma-separated paste works), add a role
   such as "Data Engineer", pick cities, then **Show my matches**.
3. **Matching** (`/matching`): the field narrows to the jobs that share a skill with you, the survivors gather, and the
   Top-K glass cards rise onto a stepped podium in score order. Each of the four stages shows its real server time
   from `timings_ms`. Press **Stay on this view** to hold it while presenting.
4. **Results**: filters re-rank live; open a job to see the five score bars, matched skills and "Skills to learn".
   Show **What to learn next** (with course links), **Copy list** / **Save as PDF**, and a **Useful match?** vote.
5. **Insights**: optimised vs baseline latency, comparison counts, correctness badge.

Add `?fps` to any URL for a frame-rate meter, `?tier=static|lite|full` to force a rendering tier.

### API demo (2 minutes)

In the `/docs` page:
1. `GET /api/v1/skills/suggest?q=py` -> `python` (alias `py` resolved by the hash map + binary search).
2. `POST /api/v1/cv/parse` -> upload any `.txt`/`.pdf`/`.docx` CV; skills are extracted.
3. `POST /api/v1/recommendations` with:
   ```json
   {"profile": {"skills": ["python", "sql", "excel"], "experience_years": 3,
                "target_roles": ["Data Analyst"], "preferred_locations": ["hà nội"]},
    "k": 5, "filters": {"salary_min": 10000000}}
   ```
   -> ranked jobs with `breakdown`, `matched_skills`, `missing_skills` and `timings_ms` per stage.
4. `GET /api/v1/jobs/{job_id}?run_id=...` -> job detail plus the stored score breakdown of that run.
5. Prove the algorithms: `python scripts/run_benchmarks.py` (about 1 minute on the sample), then read `data/benchmarks/latest.csv`.

Or with curl:
```bash
curl -s -X POST localhost:8000/api/v1/recommendations -H 'content-type: application/json' \
  -d '{"profile":{"skills":["python","sql"]},"k":3}'
```

## The full dataset (optional, ~35,000 jobs)

The bundled sample is enough for a demo. For the full VietJobs set (MIT licence, see `docs/data-licence.md`):

```bash
pip install huggingface_hub
huggingface-cli download dinhieufam/VietJobs --repo-type dataset --local-dir ./hf     # or git clone https://github.com/VinNLP/VietJobs
mkdir -p data/raw && cp hf/VietJobs.csv data/raw/          # adjust the file name if the download differs
python scripts/import_dataset.py data/raw/VietJobs.csv      # -> data/processed/vietjobs.jsonl (clean + dedupe)
python scripts/bootstrap.py --full --force                  # load into the database (~2 minutes)
python scripts/build_display_labels.py                      # optional: English labels for Vietnamese titles/skills (~30 min, needs the translate extra)
```

`data/raw/` and `data/processed/` are git-ignored; never commit the full dataset.

## Semantic scoring (optional, recommended for the demo)

Without it Sortivra scores with skills, experience, role and location (the 0.20 semantic weight moves to the skill component, as the PRD specifies).
The repository ships pre-computed vectors for the sample jobs, so enabling it takes two commands:

```bash
pip install -e "backend[ml]"        # fastembed (ONNX): no PyTorch, works on Intel/Apple Mac, Windows, Linux
python scripts/bootstrap.py         # loads the shipped vectors into the database (already-loaded DBs: add --force)
```

Restart the API. On first start it downloads the multilingual model (~220 MB, once) and warms it up, so `/health` answers
`503` for up to a minute, then reports `"semantic_enabled": true`. Set `SEMANTIC_ENABLED=false` to switch it off.
For the full dataset (or any new jobs) generate vectors with `python scripts/bootstrap.py --full --embed`; this is CPU-bound
(about 250 jobs per minute on a laptop), so run it once ahead of time.

## Tests, lint, benchmarks

```bash
cd backend && python -m pytest tests -q      # 85 tests: DSA property tests, scoring rules, ingestion, API, latency
cd frontend && npm test && npm run build     # 12 Vitest tests; type check + production build
ruff check backend scripts                   # lint (pip install ruff)
python scripts/run_benchmarks.py             # latency/comparison tables, JSON + CSV in data/benchmarks/
python scripts/label_relevance.py            # label the relevance set by hand (about 20 min) for Precision@K
python scripts/run_evaluation.py             # regenerates docs/evaluation-report.md
python scripts/export_openapi.py             # writes the API contract to docs/openapi.json
```

Measured on the full 35,404-job dataset: end-to-end recommendation **median 38 ms, p95 112 ms** (target < 300 ms);
inverted index vs linear scan retrieval **0.7 ms vs 26 ms**; bounded heap vs merge sort Top-10 **2.7 ms vs 109 ms**, outputs identical.
Details: `docs/algorithm-analysis.md`, `docs/evaluation-report.md`.

## API overview (`/api/v1`)

| Method and path | Purpose |
| --- | --- |
| `GET /health` | readiness, jobs indexed, semantic on/off |
| `GET /skills/suggest?q=` · `GET /titles/suggest?q=` | prefix autocomplete (binary search) |
| `GET /filters/meta` | categories, cities, employment types, work modes with counts, salary bounds |
| `POST /cv/parse` | extract skills and years from a CV (not stored) |
| `POST /candidates/profile` | create/update a profile (persisted only with `consent_stored: true`) |
| `POST /recommendations` | Top-K ranked jobs with explanations |
| `GET /jobs/{id}?run_id=` | job detail (+ stored breakdown) |
| `POST /benchmarks` (header `X-Admin-Token`) · `GET /benchmarks/latest` | run / read benchmarks |

Errors share one envelope: `{"error": {"code", "message", "fields"?}, "request_id"}`. Limits: K 1-50, 60 skills, CV 5 MB, 60 requests/min/IP.

## Frontend: The Living Index

React 18 + TypeScript + Vite, TanStack Query, React Hook Form + Zod, Recharts, and three.js through
`@react-three/fiber` 8 / `@react-three/drei` 9 (the React 18 line; fiber 9 needs React 19).
Only five colours are used (`#164A41 #4D774E #9DC88D #F1B24A #FFFFFF`, tints via `color-mix`), with Bricolage Grotesque and DM Sans.

- **3D only where it tells the story**: the landing and the matching view. Results, forms, filters, job detail and
  Insights are plain, accessible HTML/CSS.
- **Rendering tiers**: desktop draws ~35k instanced points and glass (transmission) cards. Phones and touch devices draw 5k
  points and no transmission. `prefers-reduced-motion`, missing WebGL, or a lost context show a still SVG field and an HTML podium.
- **Performance**: `frameloop="demand"` with a driver that only requests frames while the scene is visible; one
  `InstancedMesh` animated in its vertex shader; no React state per frame (`useFrame` on refs and a plain mutable bus);
  `PerformanceMonitor` lowers the pixel ratio from 1.75 in 0.25 steps (last step 0.75 on fill-rate-bound GPUs);
  the three.js chunk (~250 KB gzip) loads lazily and never blocks the first paint.
- The canvas is `aria-hidden`; everything it shows is also in the HTML (stage list, live summary, results).

## For fresh graduates

- **Open to graduates only** (first filter): internships, fresher/junior roles and ads asking for at most one year. Matching cards carry a badge.
- **What to learn next** (above the results): the skills you lack, ranked by how many of your matching jobs ask for them, and how many
  ads each one would turn into a full skill match. Personality traits listed as "skills" in the ads are left out (`backend/config/not_learnable.json`).

## Language: English and Vietnamese

A language switcher ("EN ▾" / "VI ▾") sits in the header (and the mobile menu). The choice is stored in the browser and can be forced
with `?lang=vi` or `?lang=en`; the first visit follows the browser language. All interface text, dataset labels (employment type,
work mode, categories, cities), numbers, salaries and error messages change without a reload. Job ad text is shown as written
(it is source data) with a small "Original ad in Vietnamese" tag when it differs from the interface language.

### Translate this ad (English interface, optional)

With the interface in English, each Vietnamese ad section has a **Translate to English** button. It calls `POST /api/v1/translate`
(a stored `job_id` and a field, never free text), which runs the self-hosted
[opus-mt-vi-en](https://huggingface.co/Helsinki-NLP/opus-mt-vi-en) model through CTranslate2 on the CPU: free, no API key, the text never
leaves your machine. The translation is labelled "Machine-translated to English", can be flipped back to the original, and is cached per ad.

```bash
pip install -e "backend[translate]"   # ctranslate2 + sentencepiece (no PyTorch)
# the ~140 MB model downloads to data/models/ on the first translation (or: huggingface-cli download gaudi/opus-mt-vi-en-ctranslate2 --local-dir data/models/opus-mt-vi-en-ct2)
```

Without the extra, the button simply does not appear (`/health` reports `translation_available`). Set `TRANSLATION_ENABLED=false` to turn it off.
The first translation after a restart takes about 5-10 s (model load); after that about 1 s per ad section. Quality is that of a small
open model: fine for the gist, weaker on slang, product names and unusual skill spellings (e.g. "Javascript" can come out wrong).

```bash
cd frontend
npm run i18n:check     # en/vi have the same keys, placeholders and markup; no empty or unused strings
npm run lint           # no hardcoded text in JSX (eslint-plugin-i18next)
npm run i18n:values    # regenerate docs/i18n-data-values.md from the running API
npm run test:e2e       # Playwright: 25 browser tests (i18n + axe in both languages, and the UAT journeys TC-01..TC-32); needs the API on :8000 and Chrome
```

In development `?lang=pseudo` turns every translated string into accented, longer text in brackets: anything still in plain
English is hardcoded. The Vietnamese was written by an AI and **needs native-speaker review** (`docs/i18n-glossary.md`).

## Configuration

Copy `.env.example` to `.env` (optional). Key variables: `DATABASE_URL` (default SQLite file; PostgreSQL supported),
`FRONTEND_ORIGIN` (CORS), `ADMIN_TOKEN` (enables `POST /benchmarks`), `SEMANTIC_ENABLED`, `RATE_LIMIT_PER_MIN`.

## Project layout

```
backend/src/sortivra/   api/ application/ ai/ dsa/ domain/ infrastructure/ evaluation/
backend/config/         scoring_v1.json (frozen weights), skill_aliases.json
backend/tests/          unit/ integration/ performance/
scripts/                bootstrap, import_dataset, run_benchmarks, build_relevance_set, run_evaluation
data/sample/            5,000-job demo sample (seed 42; up to 800 tech jobs: AI, data, software, DevOps; rest stratified by category)
docs/                   system-architecture, algorithm-analysis, decisions, evaluation-report, dataset audit, licence
frontend/src/            api/ components/ pages/ state/ styles/ three/ (lazy-loaded WebGL scene) test/
```

## Docker (optional)

`cp .env.example .env && docker compose up --build` starts PostgreSQL, the API (runs Alembic migrations) and a one-shot ingestion of the sample.
This path has not been exercised in CI; the SQLite quick start above is the supported route.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `503 INDEX_NOT_READY` | indexes are still building; wait and retry `/health` |
| `jobs_indexed: 0` | run `python scripts/bootstrap.py` from the repository root |
| `semantic_enabled: false` | install `backend[ml]`, then `python scripts/bootstrap.py --force`; check the API log for "embedding model failed to load" |
| `sortivra.db` locked or stale | stop the server, delete `sortivra.db`, rerun `bootstrap.py` |
| Port 8000 busy | `uvicorn ... --port 8001` |

## Limits and honesty notes
- Relevance quality (Precision@K) is not claimed: it needs the manual labelling set (`python scripts/label_relevance.py`, rubric in `docs/relevance-rubric.md`); the report says "pending" until it is done.
- A profile with only target roles (no skills) is matched by job-title words instead of skills; see `docs/decisions.md`.
- Scores favour jobs that list few skills, because the skill component is `|matched| / |job skills|` as specified.

## Licence
MIT (`LICENSE`). The VietJobs dataset is MIT-licensed by VinNLP (2025).
