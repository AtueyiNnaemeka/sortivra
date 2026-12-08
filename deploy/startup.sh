#!/bin/sh
# Azure App Service start command (see docs/deployment.md). Runs from the unpacked application folder.
set -e
APP="$(cd "$(dirname "$0")" && pwd)"

# The job catalogue is read-only: copy it to local disk, which is much faster than the /home network share.
cp -f "$APP/data/jobs.db" /tmp/jobs.db
# Visitor data (runs, votes) lives on /home so it survives restarts and redeploys.
STATE="${STATE_DIR:-/home/data}"
mkdir -p "$STATE"
[ -f "$STATE/app.db" ] || cp "$APP/data/app.db" "$STATE/app.db"

export JOBS_DATABASE_URL="sqlite:////tmp/jobs.db"
export DATABASE_URL="sqlite:///$STATE/app.db"
export BACKGROUND_LOAD=false
export FASTEMBED_CACHE_PATH="$APP/models/fastembed"
export PYTHONPATH="$APP/backend/src"

# Only App Service's own front ends (private addresses) may set the client IP used for rate limiting.
cd "$APP/backend"
exec python -m uvicorn sortivra.main:create_app --factory --host 0.0.0.0 --port "${PORT:-8000}" \
  --proxy-headers --forwarded-allow-ips="127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,169.254.0.0/16" \
  --timeout-graceful-shutdown 5
