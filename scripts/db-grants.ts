// Gives the application account exactly what it needs. Run after every migration.
import "dotenv/config";
import { connect } from "../src/infrastructure/connect";

const APP = "'msr_app'@'%'";
const MAY_DELETE = new Set(["session", "push_device", "account", "verification", "two_factor", "user_site", "role_permission", "dashboard_chart", "dashboard_role"]);

export async function grant(migrateUrl: string) {
  const db = connect(migrateUrl);
  const schema = new URL(migrateUrl).pathname.slice(1);
  try {
    const tables = await db.$queryRaw<{ name: string }[]>`
      SELECT TABLE_NAME AS name FROM information_schema.tables WHERE table_schema = ${schema}`;
    for (const { name } of tables) {
      // Migration history is read so backups include it: without it a restored database cannot be updated.
      // The activity log can be added to and read, never rewritten.
      const rights = name === "_prisma_migrations" ? "SELECT" : ["audit_log", "audit_seal", "payment_event", "payment_invoice", "service_record"].includes(name) ? "SELECT, INSERT" : `SELECT, INSERT, UPDATE${MAY_DELETE.has(name) ? ", DELETE" : ""}`;
      // Table names come from the database's own catalogue, never from a user.
      await db.$executeRawUnsafe(`GRANT ${rights} ON \`${schema}\`.\`${name}\` TO ${APP}`);
    }
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1]?.endsWith("db-grants.ts")) {
  await grant(process.env.MIGRATE_DATABASE_URL!);
}
