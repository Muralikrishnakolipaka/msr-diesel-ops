// Runs scheduled and requested backups, one at a time, and sends payment alerts and links activity-log entries.
import "dotenv/config";
import { context, trace } from "@opentelemetry/api";
import { suppressTracing } from "@opentelemetry/core";
import { sealNew } from "../src/features/audit/application/seal";
import { deliverDue } from "../src/features/alerts/application/deliver";
import { openDestinations } from "../src/features/backup/application/destinations";
import { performNext, queueIfDue } from "../src/features/backup/application/runs";
import { connect } from "../src/infrastructure/connect";
import { encryptedDump } from "../src/infrastructure/dump";
import { requireEnv } from "../src/infrastructure/env";
import { pushKeys } from "../src/infrastructure/push-key";
import { pushSender } from "../src/infrastructure/push-send";
import { log } from "../src/infrastructure/telemetry/log";
import { count, seconds } from "../src/infrastructure/telemetry/metrics";
import { startTelemetry } from "../src/infrastructure/telemetry/start";

const EVERY_MS = 30_000;
const ALERTS_EVERY_MS = 5_000;
const LINK_EVERY_MS = 2_000;
const telemetry = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? startTelemetry("msr-worker") : undefined;
const databaseUrl = requireEnv("DATABASE_URL");
const db = connect(databaseUrl);

async function tick() {
  const startedAt = new Date();
  await queueIfDue(db);
  const done = await performNext(db, {
    destinations: () => openDestinations(db),
    dump: async () => {
      const publicKey = process.env.BACKUP_PUBLIC_KEY;
      if (!publicKey) throw new Error("BACKUP_PUBLIC_KEY is not set on the server.");
      return encryptedDump(databaseUrl, publicKey);
    },
  });
  if (!done) return;
  // Only a run that did something is traced; the half-minute polls are not worth keeping.
  return { done, startedAt };
}

function report({ done, startedAt }: NonNullable<Awaited<ReturnType<typeof tick>>>) {
  const attributes = { status: done.status };
  trace.getTracer("msr").startActiveSpan("backup.run", { startTime: startedAt, attributes }, (span) => {
    log(done.status === "succeeded" ? "info" : "error", `Backup ${done.id} ${done.status}. ${done.error ?? ""}`.trim());
    span.end();
  });
  count("msr.backup.runs", attributes);
  seconds("msr.backup.duration", (Date.now() - startedAt.getTime()) / 1000, attributes);
}

process.on("SIGTERM", () => void (telemetry?.shutdown() ?? Promise.resolve()).finally(() => process.exit(0)));
log("info", "Backup worker started.");

/** Its own loop: a backup can take minutes, and an approval should not wait for it. */
async function sendAlerts() {
  const keys = pushKeys();
  if (!keys) return log("info", "Payment alerts are off: PUSH_PRIVATE_KEY is missing or not valid.");
  const send = pushSender(keys);
  log("info", "Payment alerts are on.");
  for (;;) {
    await context
      .with(suppressTracing(context.active()), () => deliverDue(db, send))
      .then((outcomes) => outcomes.forEach((result) => count("msr.alerts", { result })))
      .catch((error) => log("error", `Alerts: ${error.message ?? error}`));
    await new Promise((resolve) => setTimeout(resolve, ALERTS_EVERY_MS));
  }
}
sendAlerts().catch((error) => log("error", String(error.message ?? error)));

/** Soon after each change, so there is little time to alter an entry before it is linked. */
async function linkActivity() {
  for (;;) {
    const linked = await context.with(suppressTracing(context.active()), () => sealNew(db)).catch((error) => {
      log("error", `Activity log: ${error.message ?? error}`);
      return 0;
    });
    // A backlog, such as the whole log on the first run, is worked off without waiting.
    if (!linked) await new Promise((resolve) => setTimeout(resolve, LINK_EVERY_MS));
  }
}
void linkActivity();
for (;;) {
  await context
    .with(suppressTracing(context.active()), tick)
    .then((ran) => ran && report(ran))
    .catch((error) => log("error", String(error.message ?? error)));
  await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
}
