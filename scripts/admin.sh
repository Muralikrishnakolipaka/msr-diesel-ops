#!/bin/sh
# Create a super administrator, change a password, remove two-step sign-in or one payment, or empty the database.
#   ./scripts/admin.sh create|password|two-step|remove-payment|clean               on your computer
#   ./scripts/admin.sh --production create|password|two-step|remove-payment|clean  on the server
set -eu
cd "$(dirname "$0")/.."
if [ "${1:-}" = "--production" ]; then
  shift
  dc() { docker compose --env-file .env.production -f compose.prod.yaml "$@"; }
else
  dc() { docker compose "$@"; }
fi
if [ "${1:-}" != "clean" ]; then
  dc run --rm --no-deps setup npx tsx scripts/admin.ts "$@"
  exit
fi

# A copy first, so a clean can be undone. It holds everything, password hashes included: keep it private.
umask 077
mkdir -p backups
copy="backups/before-clean-$(date +%Y%m%d-%H%M%S).sql"
dc exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -uroot --single-transaction --no-tablespaces msr' < /dev/null > "$copy" || {
  rm -f "$copy"
  echo "Could not copy the database, so nothing was deleted. Is the app running?" >&2
  exit 1
}
echo "Copy of the database: $copy"
dc run --rm --no-deps setup npx tsx scripts/admin.ts clean
dc run --rm --no-deps setup npx tsx scripts/seed.ts
