import type { PrismaClient } from "@/generated/prisma/client";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import { addDays, isDate, today } from "../domain/report";

const scoped = (actor: AccessScope) => (actor.sites === "all" ? {} : { id: { in: [...actor.sites] } });
const asDate = (date: string) => new Date(`${date}T00:00:00Z`);

/** Each open site the actor may see, with its report for one date if there is one. */
export async function sitesForDay(db: PrismaClient, actor: AccessScope, date: string) {
  requirePermission(actor, "report.view");
  if (!isDate(date)) throw new Refused("That is not a date.");
  const sites = await db.site.findMany({
    where: { ...scoped(actor), active: true },
    orderBy: { name: "asc" },
    include: { reports: { where: { reportDate: asDate(date), deletedAt: null }, select: { status: true } } },
  });
  return sites.map((s) => ({ id: s.id, name: s.name, code: s.code, status: s.reports[0]?.status ?? null }));
}

/** Reports waiting for the office, oldest first. */
export async function waitingForCheck(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "report.verify");
  const reports = await db.dailyReport.findMany({
    where: { status: "submitted", deletedAt: null, site: scoped(actor) },
    orderBy: [{ reportDate: "asc" }, { id: "asc" }],
    select: { id: true, siteId: true, reportDate: true, used: true, submittedBy: true, submittedAt: true, site: { select: { name: true } } },
  });
  return reports.map((r) => ({
    id: r.id,
    siteId: r.siteId,
    site: r.site.name,
    date: r.reportDate.toISOString().slice(0, 10),
    used: Number(r.used),
    submittedBy: r.submittedBy,
    submittedAt: r.submittedAt?.toISOString() ?? null,
  }));
}

export async function ledger(db: PrismaClient, actor: AccessScope, siteId: number, from = addDays(today(), -30), to = today()) {
  requirePermission(actor, "report.view");
  if (!coversSites(actor, [siteId])) throw new Refused("That site is not one of yours.");
  if (!isDate(from) || !isDate(to) || from > to) throw new Refused("Choose a start date on or before the end date.");
  const site = await db.site.findUniqueOrThrow({ where: { id: siteId } });
  const reports = await db.dailyReport.findMany({
    where: { siteId, deletedAt: null, reportDate: { gte: asDate(from), lte: asDate(to) } },
    orderBy: { reportDate: "asc" },
    take: 1000,
  });
  const rows = reports.map((r) => ({
    date: r.reportDate.toISOString().slice(0, 10),
    opening: Number(r.opening),
    received: Number(r.received),
    used: Number(r.used),
    adjustment: Number(r.adjustment),
    closing: Number(r.closing),
    status: r.status,
  }));
  return { site: { id: site.id, name: site.name, code: site.code }, from, to, rows };
}
