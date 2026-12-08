# Cloud Run image for the Sortivra API: code, job catalogue, vectors and both models are baked in, so a cold start
# downloads nothing. Build context = repository root (see deploy/cloudbuild.yaml and docs/deployment.md).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    FASTEMBED_CACHE_PATH=/app/models/fastembed

# Layout mirrors the repository (/app/backend, /app/data) because the app resolves config and data from its source
# path; the editable install keeps that path at /app/backend/src.
WORKDIR /app
COPY backend/pyproject.toml backend/
COPY backend/src backend/src
RUN pip install -e "./backend[ml,translate]"

# the multilingual embedding model (ONNX), fetched once at build time into the image
RUN python -c "from fastembed import TextEmbedding; TextEmbedding(model_name='sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2')"

COPY backend/config backend/config
COPY data/models/opus-mt-vi-en-ct2 data/models/opus-mt-vi-en-ct2
COPY data/processed/display_en.json data/processed/display_en.json
COPY deploy/data/jobs.db deploy/data/app.db data/

# jobs.db is read-only; runs and votes go to the small app.db (lost when the instance stops: accepted for this demo)
ENV JOBS_DATABASE_URL=sqlite:////app/data/jobs.db \
    DATABASE_URL=sqlite:////app/data/app.db \
    BACKGROUND_LOAD=false \
    TRANSLATION_ENABLED=true \
    SEMANTIC_ENABLED=true

WORKDIR /app/backend
EXPOSE 8080
# --proxy-headers: the client IP (rate limiting) comes from Cloud Run's X-Forwarded-For
CMD exec uvicorn sortivra.main:create_app --factory --host 0.0.0.0 --port "${PORT:-8080}" \
    --proxy-headers --forwarded-allow-ips="*" --timeout-graceful-shutdown 5
