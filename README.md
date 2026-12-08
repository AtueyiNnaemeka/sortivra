# Sortivra

**Job matching for new graduates in Vietnam and the UK, with a ranking you can check.**

[![ci](https://github.com/AtueyiNnaemeka/sortivra/actions/workflows/ci.yml/badge.svg)](https://github.com/AtueyiNnaemeka/sortivra/actions/workflows/ci.yml)
[![licence: MIT](https://img.shields.io/badge/licence-MIT-164A41)](LICENSE)

Upload a CV or list your skills, and Sortivra ranks real job ads by how well they fit. Every match shows the skills you
have, the ones you lack and a five-part score breakdown. The interface is in English and Vietnamese. The job data is
about 35,000 Vietnamese ads; a 5,000-job sample is included in this repository.

Built for COMP50065 Data Structures & Algorithms. The assessed core is a hand-written engine (inverted index, bounded
min-heap, AVL tree, binary search, hash maps and sets, FIFO queue); the AI parts support it and never replace it.

![Sortivra landing page](docs/i18n-screenshots/en-landing.png)

## Contents

[Try it online](#try-it-online) · [Run it locally](#run-it-locally) · [Tests](#tests) ·
[Deploy your own copy](#deploy-your-own-copy) · [Features](#features) · [How it works](#how-it-works) ·
[API](#api) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting)

## Try it online

- Site: <https://kind-hill-09b8d0600.5.azurestaticapps.net>
- API health: <https://sortivra-api.azurewebsites.net/api/v1/health> · API docs:
  <https://sortivra-api.azurewebsites.net/docs>

It runs on student cloud credit, so it may be switched off after the course. The local setup below needs no account.

To try it: choose **Find my matches**, add a few skills (for example `python, sql, excel`) or upload one of the sample
CVs in [docs/testing/test-data](docs/testing/test-data), add a role and a city, then open a result to see why it ranks
there. [docs/testing/test-cases.md](docs/testing/test-cases.md) is a step-by-step acceptance test script.

## Run it locally

You need **Python 3.11 or 3.12**, **Node 18 or newer** and **git**. No database server, Docker or dataset download.

**Terminal 1: API**

```bash
git clone https://github.com/AtueyiNnaemeka/sortivra.git
cd sortivra

python3 -m venv .venv
source .venv/bin/activate            # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -e "backend[test,ml,translate]" ruff

python scripts/bootstrap.py          # creates sortivra.db with the 5,000-job sample and its vectors
cd backend
uvicorn sortivra.main:create_app --factory --port 8000
```

**Terminal 2: website**

```bash
cd sortivra/frontend
npm install
npm run dev
```

Open **<http://localhost:5173>**. API documentation is at <http://localhost:8000/docs>.

- The first start downloads the multilingual embedding model (about 220 MB, once). Until the indexes are ready the API
  answers `503` and the site shows "Search is starting up".
- The translation model (about 140 MB) downloads the first time you press **Translate to English** on an ad.
- To skip the models, install `backend[test]` only; matching then uses skills, experience, role and location.
- For the Insights page, run `python scripts/run_benchmarks.py` once (about a minute).
- On macOS or Linux, `make setup`, `make run` and `make web` are shortcuts for the steps above.

### Full dataset (optional)

About 35,000 jobs from [VietJobs](https://github.com/VinNLP/VietJobs) (MIT licence, see
[docs/data-licence.md](docs/data-licence.md)). Put the CSV at `data/raw/VietJobs.csv`, then:

```bash
python scripts/import_dataset.py data/raw/VietJobs.csv    # clean and de-duplicate
python scripts/bootstrap.py --full --force                # load
python scripts/bootstrap.py --full --embed                # vectors: CPU only, about 2-3 hours
python scripts/build_display_labels.py                    # optional English titles and skills, about 30 minutes
```

`data/raw/`, `data/processed/` and `data/models/` are git-ignored.

## Tests

With the virtualenv active, from the repository root:

```bash
cd backend && python -m pytest tests -q && cd ..    # 104 tests: engine, scoring, ingestion, API, latency
ruff check backend scripts && ruff format --check backend scripts

cd frontend
npm test                 # 42 unit and component tests
npm run lint             # no hardcoded interface text
npm run i18n:check       # English and Vietnamese stay complete and consistent
npm run build            # type check and production build
npm run test:e2e         # 25 browser tests; needs the API on :8000 and Google Chrome
```

The browser tests cover both languages, accessibility (axe) and the acceptance journeys. Run
`python scripts/run_benchmarks.py` first (one test reads the Insights page). With the bundled sample, 23 of the 25
pass: the other two check English job titles and skill names, which exist only after the
[full dataset](#full-dataset-optional) import and `build_display_labels.py`. Continuous integration runs everything
above except the browser tests.

To run the browser tests against a deployed copy instead:

```bash
E2E_BASE_URL=https://kind-hill-09b8d0600.5.azurestaticapps.net \
E2E_API_URL=https://sortivra-api.azurewebsites.net/api/v1 npm run test:e2e
```

## Deploy your own copy

[docs/deployment.md](docs/deployment.md) takes a fresh clone to Azure App Service and Static Web Apps, including cost,
testing the deployed site and removing it again.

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
- Multilingual semantic similarity (fastembed, ONNX, on CPU) and on-demand Vietnamese to English ad translation
- For graduates: an **Open to graduates only** filter (internships, fresher and junior roles, up to one year)
- No accounts, no tracking: a profile is stored only if the user ticks consent; match votes carry no profile or identity

## How it works

| Layer | Technology |
| --- | --- |
| Website | React 18, TypeScript, Vite, TanStack Query, three.js (`@react-three/fiber`) |
| API | FastAPI, SQLAlchemy, SQLite by default (PostgreSQL supported) |
| Engine | Hand-written data structures in `backend/src/sortivra/dsa/` |
| Models | Multilingual MiniLM embeddings; opus-mt-vi-en translation; both run locally, no API keys |

The inverted index finds jobs that share a skill, filters narrow them (AVL tree for salary ranges), each is scored, and
a bounded min-heap keeps the best K. [System architecture](docs/system-architecture.md) and
[design decisions](docs/decisions.md) explain the choices.

Measured on the full 35,404-job dataset: end-to-end recommendation **median 38 ms, p95 112 ms** (target < 300 ms);
inverted index vs linear scan retrieval **0.7 ms vs 26 ms**; bounded heap vs merge sort Top-10 **2.7 ms vs 109 ms**, outputs identical.
Details: [algorithm analysis](docs/algorithm-analysis.md) and [evaluation report](docs/evaluation-report.md).

## API

All paths start with `/api/v1`.

| Method and path | Purpose |
| --- | --- |
| `GET /health` | readiness, jobs indexed, semantic on/off |
| `GET /skills/suggest?q=` · `GET /titles/suggest?q=` | prefix autocomplete (binary search) |
| `GET /filters/meta` | categories, cities, employment types, work modes with counts, salary bounds |
| `POST /cv/parse` | extract skills and years from a CV (not stored) |
| `POST /candidates/profile` | create/update a profile (persisted only with `consent_stored: true`) |
| `POST /recommendations` | Top-K ranked jobs with explanations |
| `GET /jobs/{id}?run_id=` | job detail (+ stored breakdown) |
| `POST /translate` | translate a stored job ad field from Vietnamese to English |
| `POST /feedback` · `GET /feedback/summary` | rate a shown result · share rated useful |
| `POST /benchmarks` (header `X-Admin-Token`) · `GET /benchmarks/latest` | run / read benchmarks |

Errors share one envelope: `{"error": {"code", "message", "fields"?}, "request_id"}`. Limits: K 1-50, 60 skills, CV 5 MB, 60 requests/min/IP.

```bash
curl -s -X POST localhost:8000/api/v1/recommendations -H 'content-type: application/json' \
  -d '{"profile":{"skills":["python","sql"]},"k":3}'
```

The contract is in [docs/openapi.json](docs/openapi.json) (`python scripts/export_openapi.py` regenerates it).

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

Add `?fps` to any URL for a frame-rate meter, or `?tier=static|lite|full` to force a rendering tier.

## Languages

The header switcher, or `?lang=en` / `?lang=vi`, changes all interface text, dataset labels, numbers, salaries and
errors without a reload. Job ads are shown as written, with an optional machine translation in the English interface
that is labelled, reversible and never sends text to an outside service. In development, `?lang=pseudo` exposes any
hardcoded string. The Vietnamese copy was written with AI and still needs native-speaker review
([glossary](docs/i18n-glossary.md)).

## Configuration

Everything has a default. The API reads these environment variables ([.env.example](.env.example) lists them for
Docker Compose; the local server does not load a `.env` file by itself):

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///sortivra.db` in the repository root | database |
| `FRONTEND_ORIGIN` | local Vite addresses | allowed web origins, comma-separated |
| `SEMANTIC_ENABLED`, `TRANSLATION_ENABLED` | `true` | switch the models off |
| `ADMIN_TOKEN` | empty | enables `POST /benchmarks` |
| `RATE_LIMIT_PER_MIN` | `60` | requests per minute per IP on write routes |

The website reads `VITE_API_BASE_URL` at build time (default `http://localhost:8000/api/v1`).

## Project layout

```
backend/src/sortivra/   api/ application/ ai/ dsa/ domain/ infrastructure/ evaluation/
backend/config/         scoring weights, skill aliases, title glossary
backend/tests/          unit/ integration/ performance/
frontend/src/           api/ components/ pages/ state/ i18n/ styles/ three/ test/
frontend/e2e/           browser tests
scripts/                data setup, benchmarks, evaluation, test pack, deployment package
deploy/                 start script and pinned requirements for Azure
data/sample/            5,000-job demo sample (seed 42) and its vectors
data/benchmarks/        latest benchmark results
data/evaluation/        relevance labelling set
docs/                   architecture, analysis, decisions, deployment, testing
```

| Script | What it does |
| --- | --- |
| `bootstrap.py` | create the database and load jobs and vectors |
| `import_dataset.py` · `audit_dataset.py` | clean the raw dataset · report its quality |
| `build_display_labels.py` · `export_sample_embeddings.py` | English labels · regenerate the sample vectors |
| `run_benchmarks.py` · `run_evaluation.py` | speed tables · evaluation report |
| `build_relevance_set.py` · `label_relevance.py` | prepare and label the relevance set |
| `make_test_pack.py` · `export_openapi.py` | acceptance test pack · API contract |
| `make_deploy_db.py` · `make_azure_package.py` | deployment package (`make deploy-package`) |

## Docker (optional)

`cp .env.example .env && docker compose up --build` starts PostgreSQL, the API (with Alembic migrations) and a one-off
load of the sample. This path is not exercised in CI; the local setup above is the supported route.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `503 INDEX_NOT_READY` | indexes are still building; wait and retry `/health` |
| `jobs_indexed: 0` | run `python scripts/bootstrap.py` from the repository root |
| `semantic_enabled: false` | install `backend[ml]`, then `python scripts/bootstrap.py --force`; check the API log for "embedding model failed to load" |
| Site shows a connection error | check the API is running on :8000 and that you opened the site on `localhost:5173` |
| `sortivra.db` locked or stale | stop the server, delete `sortivra.db`, rerun `bootstrap.py` |
| Port 8000 busy | `uvicorn ... --port 8001` |

## Limits and honesty notes
- Relevance quality (Precision@K) is not claimed: it needs the manual labelling set (`python scripts/label_relevance.py`, [rubric](docs/relevance-rubric.md)); the report says "pending" until it is done.
- A profile with only target roles (no skills) is matched by job-title words instead of skills; see `docs/decisions.md`.
- Scores favour jobs that list few skills, because the skill component is `|matched| / |job skills|` as specified.

## Licence
Code: MIT ([LICENSE](LICENSE)). The VietJobs dataset is MIT-licensed by VinNLP (2025). Photo credits:
[frontend/public/img/landing/CREDITS.md](frontend/public/img/landing/CREDITS.md).
