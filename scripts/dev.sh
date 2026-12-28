#!/bin/sh
# Everything runs in Docker. Creates .env on first use, then builds and starts.
set -eu
cd "$(dirname "$0")/.."

# Server IP from hostname -I. Override: sudo SERVER_IP=x.x.x.x ./scripts/dev.sh
export SERVER_IP="${SERVER_IP:-$(hostname -I | cut -d' ' -f1)}"

[ -f .env ] || docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-slim node scripts/setup-env.mjs
# Settings files written before backups existed lack their key.
grep -q '^BACKUP_SECRET_KEY=' .env || echo "BACKUP_SECRET_KEY=$(head -c 32 /dev/urandom | base64)" >> .env

# Shell variables win over .env, so a localhost value there cannot break sign-in.
PORT=$(sed -n 's/^WEB_PORT=//p' .env)
URL="http://$SERVER_IP:${PORT:-3000}"
export BETTER_AUTH_URL="$URL" ALLOWED_DEV_ORIGIN="$SERVER_IP"

# Build before touching the running app. Retry, since npm downloads can time out.
n=1
until docker compose build setup web worker; do
  [ "$n" -ge 3 ] && { echo "Build failed 3 times. Check the network."; exit 1; }
  n=$((n+1))
  echo "Build retry $n/3"
  sleep 15
done

# Removing the old containers together with their unnamed volumes (node_modules, .next) gives fresh
# dependencies without leaving a copy behind each time. The database is a named volume and is kept.
docker compose rm --stop --force --volumes setup web worker >/dev/null
docker compose up --build --detach --wait web worker
# Earlier builds of this project's image only.
docker image prune --force --filter label=com.docker.compose.project=msr-diesel-ops >/dev/null
echo "Open $URL. First sign-in: ADMIN_MOBILE and ADMIN_PASSWORD in .env."
