// Removes activity-log entries older than two years. Needs the migration account: the app cannot delete them.
import "dotenv/config";
import { purgeLog } from "../src/features/audit/application/seal";
import { connect } from "../src/infrastructure/connect";
import { requireEnv } from "../src/infrastructure/env";

const KEEP_YEARS = 2;
const before = new Date();
before.setFullYear(before.getFullYear() - KEEP_YEARS);

const db = connect(requireEnv("MIGRATE_DATABASE_URL"));
try {
  console.log(`Removed ${await purgeLog(db, before)} entries.`);
} finally {
  await db.$disconnect();
}
