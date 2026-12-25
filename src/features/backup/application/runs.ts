import { createHash } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { isDue, toKeep, warning } from "../domain/schedule";
import type { Kind } from "./destinations";
import type { Storage } from "./storage";

export const DEFAULT_PLAN = { time: "02:00", keepDaily: 30, keepMonthly: 12 };
/** A run still "running" after this was interrupted. */
const ABANDONED_MS = 2 * 3_600_000;
const SYSTEM = { userId: null, userName: "Backup worker" };

export const planInput = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time."),
  keepDaily: z.coerce.number().int().min(1, "Keep at least 1 day.").max(366),
  keepMonthly: z.coerce.number().int().min(0).max(120),
});

export async function getPlan(db: PrismaClient) {
  const row = await db.backupPlan.findUnique({ where: { id: 1 } });
  return row ? { time: row.time, keepDaily: row.keepDaily, keepMonthly: row.keepMonthly } : DEFAULT_PLAN;
}

export async function savePlan(db: PrismaClient, actor: AccessScope, raw: z.input<typeof planInput>) {
  requirePermission(actor, "backup.manage");
  const data = planInput.parse(raw);
  const before = await getPlan(db);
  await db.$transaction(async (tx) => {
    await tx.backupPlan.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data });
    await record(tx, { actor, action: "backup.schedule_saved", subjectType: "backup", subjectId: "plan", before, after: data });
  });
}

function requireBackupAccess(actor: AccessScope) {
  if (!actor.permissions.has("backup.run")) requirePermission(actor, "backup.manage");
}

export async function requestRun(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "backup.run");
  if (await db.backupRun.findFirst({ where: { status: { in: ["queued", "running"] } } })) {
    throw new Refused("A backup is already waiting or running.");
  }
  await db.$transaction(async (tx) => {
    const run = await tx.backupRun.create({ data: { trigger: "manual", requestedBy: actor.userName } });
    await record(tx, { actor, action: "backup.requested", subjectType: "backup", subjectId: String(run.id) });
  });
}

export async function listRuns(db: PrismaClient, actor: AccessScope) {
  requireBackupAccess(actor);
  return db.backupRun.findMany({ orderBy: { id: "desc" }, take: 30, include: { uploads: { orderBy: { id: "asc" } } } });
}

/** The sentence to show people who look after backups, or null when all is well. */
export async function backupWarning(db: PrismaClient, now = new Date()) {
  const [destinations, lastGood, last] = await Promise.all([
    db.backupDestination.count({ where: { enabled: true } }),
    db.backupRun.findFirst({ where: { status: "succeeded" }, orderBy: { id: "desc" } }),
    db.backupRun.findFirst({ where: { status: { in: ["succeeded", "failed"] } }, orderBy: { id: "desc" } }),
  ]);
  return warning({ destinations, lastGood: lastGood?.finishedAt ?? null, lastFailed: last?.status === "failed" }, now);
}

/** Queues today's run when its time has come. Nothing is queued while there is nowhere to send it. */
export async function queueIfDue(db: PrismaClient, now = new Date()) {
  if (!(await db.backupDestination.count({ where: { enabled: true } }))) return;
  const [{ time }, last] = await Promise.all([
    getPlan(db),
    db.backupRun.findFirst({ where: { trigger: "schedule" }, orderBy: { id: "desc" } }),
  ]);
  if (isDue(now, time, last?.queuedAt ?? null)) await db.backupRun.create({ data: { trigger: "schedule", requestedBy: "Schedule", queuedAt: now } });
}

export interface Tools {
  dump: () => Promise<Uint8Array<ArrayBuffer>>;
  destinations: () => Promise<{ kind: Kind; storage: Storage }[]>;
}

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
/** Error text is shown on screen and logged, so it is kept short and free of addresses with credentials. */
const reason = (error: unknown) => String((error as Error).message ?? error).replace(/:\/\/[^@\s/]+@/g, "://").slice(0, 300);

/** Takes the oldest waiting run, if any. Succeeds only when every destination gave the file back intact. */
export async function performNext(db: PrismaClient, tools: Tools, now = () => new Date()) {
  await db.backupRun.updateMany({
    where: { status: "running", startedAt: { lt: new Date(now().getTime() - ABANDONED_MS) } },
    data: { status: "failed", finishedAt: now(), error: "Interrupted before it finished." },
  });
  const waiting = await db.backupRun.findFirst({ where: { status: "queued" }, orderBy: { id: "asc" } });
  if (!waiting) return null;
  const startedAt = now();
  const claimed = await db.backupRun.updateMany({ where: { id: waiting.id, status: "queued" }, data: { status: "running", startedAt } });
  if (!claimed.count) return null;

  const problems: string[] = [];
  let sent: { bytes: number; sha256: string } | undefined;
  try {
    const destinations = await tools.destinations();
    if (!destinations.length) throw new Error("No destination is set up and switched on.");
    const data = await tools.dump();
    sent = { bytes: data.length, sha256: sha256(data) };
    const stamp = startedAt.toISOString().replace(/[-:]/g, "").slice(0, 15);
    const objectName = `msr-diesel-${stamp}-${waiting.id}.sql.gz.age`;
    for (const { kind, storage } of destinations) {
      try {
        await storage.put(objectName, data);
        if (sha256(await storage.get(objectName)) !== sent.sha256) throw new Error("The stored file does not match what was sent.");
        await db.backupUpload.create({ data: { runId: waiting.id, destination: kind, objectName, status: "succeeded", verifiedAt: now() } });
      } catch (error) {
        problems.push(`${kind}: ${reason(error)}`);
        await db.backupUpload.create({ data: { runId: waiting.id, destination: kind, objectName, status: "failed", error: reason(error) } });
      }
    }
    await removeOld(db, destinations, problems);
  } catch (error) {
    problems.push(reason(error));
  }

  const status = problems.length ? "failed" : "succeeded";
  const error = problems.join(" · ").slice(0, 1000) || null;
  await db.$transaction(async (tx) => {
    await tx.backupRun.update({ where: { id: waiting.id }, data: { status, finishedAt: now(), bytes: sent?.bytes, sha256: sent?.sha256, error } });
    await record(tx, { actor: SYSTEM, action: `backup.${status}`, subjectType: "backup", subjectId: String(waiting.id), ...(error && { after: { error } }) });
  });
  return { id: waiting.id, status, error };
}

async function removeOld(db: PrismaClient, destinations: { kind: Kind; storage: Storage }[], problems: string[]) {
  const { keepDaily, keepMonthly } = await getPlan(db);
  for (const { kind, storage } of destinations) {
    const uploads = await db.backupUpload.findMany({ where: { destination: kind, status: "succeeded", removedAt: null }, select: { id: true, objectName: true, verifiedAt: true } });
    const dated = uploads.map((u) => ({ ...u, at: u.verifiedAt! }));
    const keep = toKeep(dated, keepDaily, keepMonthly);
    for (const old of dated.filter((u) => !keep.has(u))) {
      try {
        await storage.remove(old.objectName);
        await db.backupUpload.update({ where: { id: old.id }, data: { removedAt: new Date() } });
      } catch (error) {
        problems.push(`${kind}, removing an old file: ${reason(error)}`);
      }
    }
  }
}
