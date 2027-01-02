#!/bin/sh
# Builds and starts production on a server, or updates it. Creates no accounts: see scripts/admin.sh.
# First run:  DOMAIN=diesel.example.com LETSENCRYPT_EMAIL=you@example.com ./scripts/deploy.sh
# Later:      git pull && ./scripts/deploy.sh
# Another web server already on ports 80 and 443: add BEHIND_PROXY=yes (once is enough; it is saved).
set -eu
cd "$(dirname "$0")/.."

if [ ! -f .env.production ]; then
  [ -n "${DOMAIN:-}" ] && [ -n "${LETSENCRYPT_EMAIL:-}" ] ||
    { echo "First run: DOMAIN=diesel.example.com LETSENCRYPT_EMAIL=you@example.com ./scripts/deploy.sh" >&2; exit 1; }
  docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/app -w /app -e DOMAIN -e LETSENCRYPT_EMAIL node:24-slim node scripts/setup-env.mjs production
fi

# MySQL and nginx read these folders as their own users. A strict umask would leave them unreadable, and
# MySQL then creates no database users.
chmod -R a+rX db deploy

# Settings files written before payment alerts existed lack their key.
grep -q '^PUSH_PRIVATE_KEY=' .env.production || echo "PUSH_PRIVATE_KEY=$(head -c 32 /dev/urandom | base64 | tr '+/' '-_' | tr -d '=')" >> .env.production

if [ "${BEHIND_PROXY:-}" = yes ] && ! grep -q '^BEHIND_PROXY=' .env.production; then
  echo "BEHIND_PROXY=yes" >> .env.production
fi
if grep -q '^BEHIND_PROXY=yes$' .env.production; then
  dc() { docker compose --env-file .env.production -f compose.prod.yaml -f compose.behind-proxy.yaml "$@"; }
  # Left over from a first attempt with this app's own nginx.
  dc rm --stop --force nginx certbot certs
  dc up --build --detach --wait web worker
  port=$(sed -n 's/^APP_PORT=//p' .env.production)
  echo "Running at http://127.0.0.1:${port:-3180}, on this machine only. No accounts are created: ./scripts/admin.sh --production create"
  echo "Point your web server at it: deploy/nginx/behind-proxy.conf.example"
  exit 0
fi

docker compose --env-file .env.production -f compose.prod.yaml up --build --detach --wait web worker nginx certbot
domain=$(sed -n 's/^DOMAIN=//p' .env.production)
echo "Running at https://$domain. No accounts are created: ./scripts/admin.sh --production create"
[ "$domain" = localhost ] || echo "For a trusted certificate (once): ./deploy/issue-certificate.sh --staging"
