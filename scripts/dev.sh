#!/bin/sh
export SERVER_IP=$(hostname -I | cut -d" " -f1)
# Everything runs in Docker. Creates .env on first use, then builds and starts.
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-slim node scripts/setup-env.mjs
# Settings files written before backups existed lack their key.
grep -q '^BACKUP_SECRET_KEY=' .env || echo "BACKUP_SECRET_KEY=$(head -c 32 /dev/urandom | base64)" >> .env

# Removing the old containers together with their unnamed volumes (node_modules, .next) gives fresh
# dependencies without leaving a copy behind each time. The database is a named volume and is kept.
docker compose rm --stop --force --volumes setup web worker >/dev/null
docker compose up --build --detach --wait web worker
# Earlier builds of this project's image only.
docker image prune --force --filter label=com.docker.compose.project=msr-diesel-ops >/dev/null
echo "Open http://localhost:3000. First sign-in: ADMIN_MOBILE and ADMIN_PASSWORD in .env."
