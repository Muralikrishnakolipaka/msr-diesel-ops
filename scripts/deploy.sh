#!/bin/sh
# Builds and starts production on a server, or updates it. Creates no accounts: see scripts/admin.sh.
# First run:  DOMAIN=diesel.example.com LETSENCRYPT_EMAIL=you@example.com ./scripts/deploy.sh
# Later:      git pull && ./scripts/deploy.sh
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

docker compose --env-file .env.production -f compose.prod.yaml up --build --detach --wait web worker nginx certbot
domain=$(sed -n 's/^DOMAIN=//p' .env.production)
echo "Running at https://$domain. No accounts are created: ./scripts/admin.sh --production create"
[ "$domain" = localhost ] || echo "For a trusted certificate (once): ./deploy/issue-certificate.sh --staging"
