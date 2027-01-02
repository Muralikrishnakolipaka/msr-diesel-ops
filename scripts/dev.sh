#!/bin/sh
# Everything runs in Docker. Creates .env on first use, then builds and starts.
set -eu
cd "$(dirname "$0")/.."

# A Linux server is reached by its own address; macOS has no `hostname -I`, so it stays on localhost.
# Override: SERVER_IP=x.x.x.x ./scripts/dev.sh
if [ -z "${SERVER_IP:-}" ] && [ "$(uname)" = Linux ]; then SERVER_IP=$(hostname -I | cut -d' ' -f1); fi
export SERVER_IP="${SERVER_IP:-localhost}"

[ -f .env ] || docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app node:24-slim node scripts/setup-env.mjs
# Settings files written before backups existed lack their key.
grep -q '^BACKUP_SECRET_KEY=' .env || echo "BACKUP_SECRET_KEY=$(head -c 32 /dev/urandom | base64)" >> .env
grep -q '^PUSH_PRIVATE_KEY=' .env || echo "PUSH_PRIVATE_KEY=$(head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=')" >> .env

# Linux keeps file ownership inside containers, so run them as the owner of this folder. Kept in .env so
# that other docker compose commands, and admin.sh, use it too.
[ "$(uname)" != Linux ] || grep -q '^APP_USER=' .env || echo "APP_USER=$(id -u):$(id -g)" >> .env

# MySQL reads db/ as its own user. A strict umask would leave it unreadable, and MySQL then creates no
# database users.
chmod -R a+rX db

# Shell variables win over .env, so a localhost value there cannot break sign-in.
PORT=$(sed -n 's/^WEB_PORT=//p' .env)
URL="http://$SERVER_IP:${PORT:-3000}"
export BETTER_AUTH_URL="$URL" ALLOWED_DEV_ORIGIN="$SERVER_IP"
# Open to the network only when the app is reached from elsewhere.
[ "$SERVER_IP" = localhost ] || export WEB_BIND=0.0.0.0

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
echo "Open $URL. No accounts are created: ./scripts/admin.sh create"
