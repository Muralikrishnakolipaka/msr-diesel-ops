// Runs scheduled and requested backups, one at a time.
import "dotenv/config";
import { openDestinations } from "../src/features/backup/application/destinations";
import { performNext, queueIfDue } from "../src/features/backup/application/runs";
import { connect } from "../src/infrastructure/connect";
import { encryptedDump } from "../src/infrastructure/dump";
import { requireEnv } from "../src/infrastructure/env";

const EVERY_MS = 30_000;
const databaseUrl = requireEnv("DATABASE_URL");
const db = connect(databaseUrl);

const log = (level: "info" | "error", message: string) => console.log(JSON.stringify({ at: new Date().toISOString(), level, message }));

async function tick() {
  await queueIfDue(db);
  const done = await performNext(db, {
    destinations: () => openDestinations(db),
    dump: async () => {
      const publicKey = process.env.BACKUP_PUBLIC_KEY;
      if (!publicKey) throw new Error("BACKUP_PUBLIC_KEY is not set on the server.");
      return encryptedDump(databaseUrl, publicKey);
    },
  });
  if (done) log(done.status === "succeeded" ? "info" : "error", `Backup ${done.id} ${done.status}. ${done.error ?? ""}`.trim());
}

process.on("SIGTERM", () => process.exit(0));
log("info", "Backup worker started.");
for (;;) {
  await tick().catch((error) => log("error", String(error.message ?? error)));
  await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
}
