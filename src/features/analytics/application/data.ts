/** Reads for analytics. The actor's sites are part of every query; a chosen site only narrows them. */
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import { addDays, isDate, today, specialVehicleName } from "@/features/operations/domain/report";

export interface Range {
  from: string;
  to: string;
  siteId?: number;
}

export const day = (date: Date) => date.toISOString().slice(0, 10);
export const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
export const lastDays = (count: number, siteId?: number, end = today()): Range => ({ from: addDays(end, 1 - count), to: end, siteId });

export function checkRange(actor: AccessScope, range: Range) {
  requirePermission(actor, "dashboard.view");
  if (!isDate(range.from) || !isDate(range.to) || range.from > range.to) throw new Refused("Choose a start date on or before the end date.");
  if (range.from < addDays(range.to, -365)) throw new Refused("Choose a range of a year or less.");
  if (range.siteId !== undefined && !coversSites(actor, [range.siteId])) throw new Refused("That site is not one of yours.");
}

export const siteWhere = (actor: AccessScope, siteId?: number) =>
  siteId !== undefined ? siteId : actor.sites === "all" ? undefined : { in: [...actor.sites] };

const reportsIn = (actor: AccessScope, range: Range): Prisma.DailyReportWhereInput => ({
  deletedAt: null,
  siteId: siteWhere(actor, range.siteId),
  reportDate: { gte: asDate(range.from), lte: asDate(range.to) },
});

export async function reportDays(db: PrismaClient, actor: AccessScope, range: Range) {
  checkRange(actor, range);
  requirePermission(actor, "report.view");
  const reports = await db.dailyReport.findMany({
    where: reportsIn(actor, range),
    orderBy: [{ reportDate: "asc" }, { siteId: "asc" }],
    include: { site: { select: { name: true } } },
  });
  return reports.map((r) => ({
    id: r.id, siteId: r.siteId, site: r.site.name, date: day(r.reportDate),
    received: Number(r.received), used: Number(r.used), adjustment: Number(r.adjustment), closing: Number(r.closing),
    pricePerLitre: r.pricePerLitre === null ? null : Number(r.pricePerLitre),
    opening: Number(r.opening), status: r.status, trips: (r.tripsDay ?? 0) + (r.tripsNight ?? 0), tonnage: Number(r.tonnageDay ?? 0) + Number(r.tonnageNight ?? 0),
    submittedBy: r.submittedBy, submittedAt: r.submittedAt, verifiedBy: r.verifiedBy,
    createdAt: r.createdAt, custom: (r.custom ?? {}) as Record<string, string>,
  }));
}

export async function issueLines(db: PrismaClient, actor: AccessScope, range: Range, submittedOnly = false) {
  checkRange(actor, range);
  requirePermission(actor, "report.view");
  const lines = await db.issueLine.findMany({
    where: { deletedAt: null, report: { ...reportsIn(actor, range), ...(submittedOnly ? { status: { in: ["submitted", "verified"] } } : {}) } },
    orderBy: [{ report: { reportDate: "asc" } }, { position: "asc" }],
    include: { vehicleType: { select: { label: true } }, report: { select: { reportDate: true, siteId: true, site: { select: { name: true } } } } },
  });
  const number = (value: { toString(): string } | null) => (value === null ? null : Number(value));
  return lines.map((l) => ({
    assetId: l.assetId, meterKey: l.meterKey, registration: l.registration, type: l.vehicleType?.label ?? "", purpose: specialVehicleName(l) ?? l.purpose ?? "", crusherRole: l.crusherRole, crusherGroup: l.crusherGroup,
    siteId: l.report.siteId, site: l.report.site.name, date: day(l.report.reportDate),
    litres: Number(l.litres), run: number(l.run), meterUnit: l.meterUnit, trips: l.trips, tonnage: number(l.tonnage),
    feet: l.holes !== null && l.holeDepthFt !== null ? l.holes * Number(l.holeDepthFt) : null,
    breakdown: l.breakdown, remarks: l.remarks, category: l.vehicleCategory, shift: l.shift, custom: (l.custom ?? {}) as Record<string, string>,
  }));
}

export type ReportDay = Awaited<ReturnType<typeof reportDays>>[number];
export type IssueRow = Awaited<ReturnType<typeof issueLines>>[number];
