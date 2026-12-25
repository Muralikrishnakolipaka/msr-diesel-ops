// Removes activity-log entries older than two years. Needs the migration account: the app cannot delete them.
import "dotenv/config";
import { record } from "../src/features/audit/application/record";
import { connect } from "../src/infrastructure/connect";
import { requireEnv } from "../src/infrastructure/env";

const KEEP_YEARS = 2;
const before = new Date();
before.setFullYear(before.getFullYear() - KEEP_YEARS);

const db = connect(requireEnv("MIGRATE_DATABASE_URL"));
try {
  const { count } = await db.auditLog.deleteMany({ where: { at: { lt: before } } });
  if (count) {
    await record(db, { actor: { userId: null, userName: "Maintenance" }, action: "activity.purged", subjectType: "activity", subjectId: "all", after: { count } });
  }
  console.log(`Removed ${count} entries.`);
} finally {
  await db.$disconnect();
}
