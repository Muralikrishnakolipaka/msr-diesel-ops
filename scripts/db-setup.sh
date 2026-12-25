#!/bin/sh
set -eu
npx prisma generate
npx prisma migrate deploy
MIGRATE_DATABASE_URL="$TEST_MIGRATE_DATABASE_URL" npx prisma migrate deploy
npx tsx scripts/db-grants.ts
MIGRATE_DATABASE_URL="$TEST_MIGRATE_DATABASE_URL" npx tsx scripts/db-grants.ts
npx tsx scripts/seed.ts
