import type { PrismaClient } from "@/generated/prisma/client";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { fingerprint, fingerprintStart, isFingerprint, linkOf, START } from "../domain/chain";
import { record } from "./record";

// Entries get their number before their transaction ends, so a lower one can appear after a higher one is linked.
const LOOK_BACK = BigInt(10_000);
const AT_ONCE = 500;

/**
 * Links new entries to the ones before. Done by the worker just afterwards: linking inside each change would make
 * every save in the company wait for the one before it. Returns how many were linked.
 */
export async function sealNew(db: PrismaClient): Promise<number> {
  const [last, { _max }] = await Promise.all([
    db.auditSeal.findFirst({ orderBy: { seq: "desc" } }),
    db.auditSeal.aggregate({ _max: { auditId: true } }),
  ]);
  const from = (_max.auditId ?? BigInt(0)) - LOOK_BACK;
  const open = await db.$queryRaw<{ id: bigint }[]>`
    SELECT a.id FROM audit_log a LEFT JOIN audit_seal s ON s.auditId = a.id
    WHERE a.id > ${from} AND s.auditId IS NULL ORDER BY a.id LIMIT ${AT_ONCE}`;
  if (!open.length) return 0;
  const entries = await db.auditLog.findMany({ where: { id: { in: open.map((row) => row.id) } }, orderBy: { id: "asc" } });
  let [seq, previousHash] = [last?.seq ?? BigInt(0), last?.hash ?? START];
  const links = entries.map((entry) => {
    const link = { seq: ++seq, auditId: entry.id, previousHash, hash: linkOf(previousHash, entry) };
    previousHash = link.hash;
    return link;
  });
  // The place in the chain is the key, so a second worker at the same moment fails here and tries again.
  await db.auditSeal.createMany({ data: links });
  return links.length;
}

export async function latestFingerprint(db: PrismaClient) {
  const last = await db.auditSeal.findFirst({ orderBy: { seq: "desc" }, select: { hash: true } });
  return last ? fingerprint(last.hash) : null;
}

export interface Finding {
  entry: string;
  problem: "changed" | "missing" | "out of order";
}
export interface LogCheck {
  linked: number;
  waiting: number;
  since: Date | null;
  fingerprint: string | null;
  found: number;
  findings: Finding[];
  /** Whether a fingerprint noted earlier is still part of this log; null when none was given. */
  noted: boolean | null;
}
const SHOWN = 20;
const BATCH = 1000;

/** Works every link out again from what the log says now. */
export async function checkLog(db: PrismaClient, actor: AccessScope, notedText = ""): Promise<LogCheck> {
  requirePermission(actor, "audit.view");
  if (actor.sites !== "all") throw new Refused("Only someone with every site can check the whole log.");
  const given = notedText.trim();
  if (given && !isFingerprint(given)) throw new Refused("A fingerprint has five groups of four characters, for example 1A2B-3C4D-5E6F-7A8B-9C0D.");

  const result: LogCheck = { linked: 0, waiting: 0, since: null, fingerprint: null, found: 0, findings: [], noted: given ? false : null };
  const problem = (entry: bigint, kind: Finding["problem"]) => {
    result.found++;
    if (result.findings.length < SHOWN) result.findings.push({ entry: String(entry), problem: kind });
  };
  let [seq, expected]: [bigint, string | null] = [BigInt(0), null];
  for (;;) {
    const links = await db.auditSeal.findMany({ where: { seq: { gt: seq } }, orderBy: { seq: "asc" }, take: BATCH });
    if (!links.length) break;
    const entries = new Map((await db.auditLog.findMany({ where: { id: { in: links.map((link) => link.auditId) } } })).map((entry) => [entry.id, entry]));
    for (const link of links) {
      const entry = entries.get(link.auditId);
      if (expected === null) {
        result.since = link.sealedAt;
        expected = (await isStart(db, link.previousHash)) ? link.previousHash : START;
      }
      if (link.previousHash !== expected) problem(link.auditId, "out of order");
      if (!entry) problem(link.auditId, "missing");
      else if (linkOf(link.previousHash, entry) !== link.hash) problem(link.auditId, "changed");
      if (given && link.hash.startsWith(fingerprintStart(given))) result.noted = true;
      expected = link.hash;
    }
    result.linked += links.length;
    seq = links.at(-1)!.seq;
  }
  result.fingerprint = expected ? fingerprint(expected) : null;
  const [{ waiting }] = await db.$queryRaw<{ waiting: bigint }[]>`
    SELECT COUNT(*) AS waiting FROM audit_log a LEFT JOIN audit_seal s ON s.auditId = a.id WHERE s.auditId IS NULL`;
  result.waiting = Number(waiting);
  await record(db, {
    actor, action: "activity.checked", subjectType: "activity", subjectId: "all",
    after: { linked: result.linked, problems: result.found, fingerprint: result.fingerprint, ...(given && { noted: given, stillThere: result.noted }) },
  });
  return result;
}

/** The chain begins at the start, or where a recorded purge of old entries cut it. */
async function isStart(db: PrismaClient, previousHash: string) {
  if (previousHash === START) return true;
  const purges = await db.auditLog.findMany({ where: { action: "activity.purged" }, select: { after: true } });
  return purges.some(({ after }) => (after as { cutAt?: string } | null)?.cutAt === previousHash);
}

/** Removes linked entries from before a date, oldest first. Needs the migration account: the app cannot delete them. */
export async function purgeLog(db: PrismaClient, before: Date): Promise<number> {
  return db.$transaction(async (tx) => {
    const [kept] = await tx.$queryRaw<{ seq: bigint; previousHash: string }[]>`
      SELECT s.seq, s.previousHash FROM audit_seal s JOIN audit_log a ON a.id = s.auditId WHERE a.at >= ${before} ORDER BY s.seq LIMIT 1`;
    if (!kept) return 0;
    const count = await tx.$executeRaw`DELETE a FROM audit_log a JOIN audit_seal s ON s.auditId = a.id WHERE s.seq < ${kept.seq}`;
    await tx.auditSeal.deleteMany({ where: { seq: { lt: kept.seq } } });
    if (count) {
      await record(tx, { actor: { userId: null, userName: "Maintenance" }, action: "activity.purged", subjectType: "activity", subjectId: "all", after: { count, before: before.toISOString(), cutAt: kept.previousHash } });
    }
    return count;
  }, { timeout: 120_000 });
}
