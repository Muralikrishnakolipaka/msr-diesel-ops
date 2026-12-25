#!/bin/sh
set -eu
npx prisma generate
npx prisma migrate deploy
npx tsx scripts/db-grants.ts
# The test schema exists only in local development and CI.
if [ -n "${TEST_MIGRATE_DATABASE_URL:-}" ]; then
  MIGRATE_DATABASE_URL="$TEST_MIGRATE_DATABASE_URL" npx prisma migrate deploy
  MIGRATE_DATABASE_URL="$TEST_MIGRATE_DATABASE_URL" npx tsx scripts/db-grants.ts
fi
npx tsx scripts/seed.ts
