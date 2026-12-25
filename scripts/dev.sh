#!/bin/sh
# Everything runs in Docker. Creates .env on first use, then builds and starts.
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-slim node scripts/setup-env.mjs
docker compose up --build --renew-anon-volumes --detach --wait web
echo "Open http://localhost:3000. First sign-in: ADMIN_MOBILE and ADMIN_PASSWORD in .env."
