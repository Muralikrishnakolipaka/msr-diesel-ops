#!/bin/sh
# Create a super administrator, change a password, or remove two-step sign-in.
#   ./scripts/admin.sh create|password|two-step                 on your computer
#   ./scripts/admin.sh --production create|password|two-step    on the server
set -eu
cd "$(dirname "$0")/.."
if [ "${1:-}" = "--production" ]; then
  shift
  exec docker compose --env-file .env.production -f compose.prod.yaml run --rm --no-deps setup npx tsx scripts/admin.ts "$@"
fi
exec docker compose run --rm --no-deps setup npx tsx scripts/admin.ts "$@"
