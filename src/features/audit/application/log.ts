import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import { isDate } from "@/features/operations/domain/report";
import { changes, nameIn, subjectLink, subjectText, words } from "../domain/describe";
import { record } from "./record";
import { latestFingerprint } from "./seal";

export const PAGE_SIZE = 25;
export const MAX_EXPORT = 5000;

export interface ActivityFilter {
  from?: string;
  to?: string;
  actorId?: string;
  action?: string;
  siteId?: number;
  /** Any words in the entry, a payment code, or the exact id of one record. */
  search?: string;
  page?: number;
}

/** Someone limited to some sites sees only entries belonging to those sites. */
function visibleSites(actor: AccessScope, siteId?: number): readonly number[] | undefined {
  if (siteId) {
    if (!coversSites(actor, [siteId])) throw new Refused("That site is not yours.");
    return [siteId];
  }
  return actor.sites === "all" ? undefined : actor.sites;
}

const instant = (date: string | undefined, time: string) => (date && isDate(date) ? new Date(`${date}T${time}+05:30`) : undefined);
const escaped = (text: string) => text.replace(/[\\%_]/g, "\\$&");

function matching(actor: AccessScope, filter: ActivityFilter): Prisma.Sql {
  const sites = visibleSites(actor, filter.siteId);
  const [from, to] = [instant(filter.from, "00:00:00"), instant(filter.to, "23:59:59.999")];
  const search = filter.search?.trim().slice(0, 100);
  const conditions = [Prisma.sql`TRUE`];
  if (sites) conditions.push(sites.length ? Prisma.sql`siteId IN (${Prisma.join([...sites])})` : Prisma.sql`FALSE`);
  if (filter.actorId) conditions.push(Prisma.sql`actorId = ${filter.actorId}`);
  if (filter.action) conditions.push(Prisma.sql`action = ${filter.action}`);
  if (from) conditions.push(Prisma.sql`at >= ${from}`);
  if (to) conditions.push(Prisma.sql`at <= ${to}`);
  if (search) {
    const anywhere = `%${escaped(search)}%`;
    const has = (column: Prisma.Sql) => Prisma.sql`CONVERT(${column} USING utf8mb4) COLLATE utf8mb4_unicode_ci LIKE ${anywhere}`;
    conditions.push(Prisma.sql`(subjectId LIKE ${`${escaped(search.replace(/^PAY-/i, ""))}%`} OR ${Prisma.join([
      Prisma.sql`subjectName`, Prisma.sql`actorName`, Prisma.sql`address`, Prisma.sql`device`, Prisma.sql`\`before\``, Prisma.sql`\`after\``,
    ].map(has), " OR ")})`);
  }
  return Prisma.join(conditions, " AND ");
}

async function find(db: PrismaClient, where: Prisma.Sql, take: number, skip = 0) {
  const ids = await db.$queryRaw<{ id: bigint }[]>`SELECT id FROM audit_log WHERE ${where} ORDER BY id DESC LIMIT ${take} OFFSET ${skip}`;
  const entries = await db.auditLog.findMany({ where: { id: { in: ids.map((row) => row.id) } }, orderBy: { id: "desc" } });
  return entries.map((entry) => ({ ...entry, subjectName: entry.subjectName ?? nameIn(entry.after, entry.before) }));
}

export async function listActivity(db: PrismaClient, actor: AccessScope, filter: ActivityFilter) {
  requirePermission(actor, "audit.view");
  const page = Math.max(1, Math.trunc(filter.page || 1));
  const entries = await find(db, matching(actor, filter), PAGE_SIZE + 1, (page - 1) * PAGE_SIZE);
  return { entries: entries.slice(0, PAGE_SIZE), page, more: entries.length > PAGE_SIZE };
}

export type ActivityEntry = Awaited<ReturnType<typeof listActivity>>["entries"][number];

/** An entry as people read it. */
export function described(entry: ActivityEntry, siteName: (id: number) => string) {
  return { action: words(entry.action), subject: subjectText(entry), link: subjectLink(entry), changes: changes(entry.before, entry.after, siteName) };
}

/** The same entries as the screen shows, oldest last, with the log's fingerprint so the file can be held against it later. */
export async function exportActivity(db: PrismaClient, actor: AccessScope, filter: ActivityFilter) {
  requirePermission(actor, "audit.view");
  const entries = await find(db, matching(actor, filter), MAX_EXPORT + 1);
  if (entries.length > MAX_EXPORT) throw new Refused(`Narrow the dates or filters to download at most ${MAX_EXPORT.toLocaleString("en-IN")} entries.`);
  const fingerprint = await latestFingerprint(db);
  await record(db, { actor, action: "activity.exported", subjectType: "activity", subjectId: "download", after: { entries: entries.length, ...(filter.from && { from: filter.from }), ...(filter.to && { to: filter.to }), ...(filter.search && { search: filter.search }) } });
  return { entries, fingerprint };
}

/** The choices offered by the filters, from what the viewer may see. */
export async function activityChoices(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "audit.view");
  const sites = visibleSites(actor);
  const where = { siteId: sites && { in: [...sites] } };
  const [actions, people] = await Promise.all([
    db.auditLog.groupBy({ by: ["action"], where, orderBy: { action: "asc" } }),
    db.auditLog.groupBy({ by: ["actorId", "actorName"], where: { ...where, actorId: { not: null } }, orderBy: { actorName: "asc" } }),
  ]);
  return {
    actions: actions.map((a) => a.action),
    people: [...new Map(people.map((p) => [p.actorId!, p.actorName]))].map(([id, name]) => ({ id, name })),
  };
}
