# Deployment: Cloud Run (API) + Cloudflare Pages (frontend)

The API runs on Google Cloud Run in `asia-southeast1` (Singapore, closest to Vietnam). The frontend is a static
build on Cloudflare Pages. Both fit the free tiers for demo traffic; a $5 budget alert guards the Google side.

| Part | Where | Settings |
| --- | --- | --- |
| API | Cloud Run service `sortivra-api` | 1 vCPU, 2 GiB, min 0 / max 1 instance, request-based billing, startup CPU boost |
| Image | Artifact Registry `sortivra` | about 1.2 GB: code, 35,404 jobs + vectors, embedding and translation models |
| Frontend | Cloudflare Pages project `sortivra` | `frontend/dist`, built with `VITE_API_BASE_URL` pointing at the API |

Free-tier facts this plan relies on (checked 2026-12-08; Google and Cloudflare can change them):

- Cloud Run (request-based billing): 180,000 vCPU-seconds, 360,000 GiB-seconds and 2 million requests per month.
  At 1 vCPU / 2 GiB that is about 50 hours of active instance time a month. A billing account is required.
- Artifact Registry: 0.5 GB free; the image is larger, so expect roughly $0.10 a month for storage.
- Cloud Build: 2,500 free build-minutes a month on the default machine (one build takes about 10 minutes).
- Cloudflare Pages (free): 500 builds a month, 20,000 files, 25 MiB per file. With no `404.html`, Pages serves
  `index.html` for unknown paths, so `/results` and `/jobs/...` work on refresh without a redirect rule.

Known trade-offs, accepted for this deployment:

- **Cold start.** With min-instances 0, the first visit after about 15 idle minutes starts a new instance, which
  loads the index and models before it accepts traffic (`BACKGROUND_LOAD=false`); expect about a minute.
- **Visitor data is temporary.** Runs, "Useful match?" votes and consented profiles live in the instance's `app.db`
  and disappear when the instance stops. The job catalogue (`jobs.db`) is baked into the image and never changes.

## One-time setup (account owner)

```bash
brew install --cask google-cloud-sdk        # Google Cloud CLI
gcloud auth login
gcloud projects create PROJECT_ID           # or pick an existing project
gcloud config set project PROJECT_ID
gcloud billing accounts list                # note the ACCOUNT_ID
gcloud billing projects link PROJECT_ID --billing-account=ACCOUNT_ID
gcloud services enable run.googleapis.com artifactregistry.googleapis.com cloudbuild.googleapis.com \
  billingbudgets.googleapis.com
gcloud artifacts repositories create sortivra --repository-format=docker --location=asia-southeast1

# budget alert: e-mails the billing admins at 50%, 90% and 100% of $5 a month
gcloud billing budgets create --billing-account=ACCOUNT_ID --display-name="sortivra monthly" \
  --budget-amount=5USD --filter-projects=projects/PROJECT_ID \
  --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0

cd frontend && npx wrangler login           # Cloudflare account (free)
```

## Deploy the API

The image needs three local artefacts that are not in git: the full database with vectors (`sortivra.db`, see
"The full dataset" in the README), the translation model (`data/models/opus-mt-vi-en-ct2`) and the English display
labels (`data/processed/display_en.json`).

```bash
python scripts/make_deploy_db.py            # -> deploy/data/jobs.db (catalogue) + app.db (benchmarks only)
gcloud meta list-files-for-upload | head    # optional: what .gcloudignore will upload (about 320 MB)

IMAGE=asia-southeast1-docker.pkg.dev/PROJECT_ID/sortivra/api
gcloud builds submit --config deploy/cloudbuild.yaml --substitutions=_IMAGE=$IMAGE

gcloud run deploy sortivra-api --image $IMAGE --region asia-southeast1 \
  --cpu 1 --memory 2Gi --min-instances 0 --max-instances 1 --concurrency 10 \
  --cpu-boost --execution-environment gen2 --port 8080 --allow-unauthenticated \
  --set-env-vars FRONTEND_ORIGIN=https://sortivra.pages.dev
```

`gcloud run deploy` prints the service URL (`https://sortivra-api-....asia-southeast1.run.app`). Check it:
`curl $API_URL/api/v1/health` should say `"status":"ready"` with 35,404 jobs.

## Deploy the frontend

```bash
cd frontend
VITE_API_BASE_URL=$API_URL/api/v1 npm run build
npx wrangler pages deploy dist --project-name sortivra --branch main
```

If the Pages address is not `https://sortivra.pages.dev` (the name can be taken), update the API's allowed origin:
`gcloud run services update sortivra-api --region asia-southeast1 --update-env-vars FRONTEND_ORIGIN=https://...`.
Several origins can be given, comma-separated.

## Updating

- Code change in the API: rebuild the image and `gcloud run deploy` again (same commands).
- New jobs or vectors: rebuild `sortivra.db`, rerun `scripts/make_deploy_db.py`, then rebuild and deploy.
- Frontend change: build and `wrangler pages deploy` again.
