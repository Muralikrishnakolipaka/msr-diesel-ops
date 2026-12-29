/** The figures on the stock, usage and fleet screens. */
import type { PrismaClient } from "@/generated/prisma/client";
import { type AccessScope, requirePermission } from "@/features/identity/domain/access";
import { addDays, crusherNameKey, registrationKey, round3, sum, today } from "@/features/operations/domain/report";
import { listAssets } from "@/features/plant/application/assets";
import { dueDocuments } from "@/features/plant/domain/expiry";
import { getSettings } from "@/features/settings/application/settings";
import { dailyUse, forecastError, monthEnd, need, previousRange, ratio, runOut, unusualDay, unusualRate } from "../domain/stats";
import { checkRange, day, issueLines, type IssueRow, lastDays, type Range, reportDays, type ReportDay, siteWhere } from "./data";

/** Enough history for eight weeks of weekdays plus thirty days of checking the forecast. */
const HISTORY_DAYS = 150;

export async function stockOutlook(db: PrismaClient, actor: AccessScope, siteId?: number, now = today()) {
  const history = await reportDays(db, actor, lastDays(HISTORY_DAYS, siteId, now));
  const { leadDays, unusualPercent } = await getSettings(db);
  const bySite = Map.groupBy(history, (r) => r.siteId);
  return [...bySite.values()].map((days) => {
    const latest = days[days.length - 1];
    return {
      siteId: latest.siteId, site: latest.site, asOf: latest.date, left: latest.closing,
      dailyUse: dailyUse(days), runOut: runOut(latest.closing, days, now, leadDays),
      week: need(days, now, 7), month: need(days, now, 30), monthEnd: monthEnd(days, now),
      offBy: forecastError(days), unusual: unusualDay(days, unusualPercent / 100),
    };
  }).sort((a, b) => a.site.localeCompare(b.site));
}

function stockTotals(days: ReportDay[]) {
  const used = sum(days.map((d) => d.used));
  const adjusted = sum(days.map((d) => d.adjustment));
  const priced = days.filter((d) => d.pricePerLitre !== null && d.received > 0);
  const price = ratio(sum(priced.map((d) => d.received * d.pricePerLitre!)), sum(priced.map((d) => d.received)));
  return {
    reports: days.length,
    received: days.length ? sum(days.map((d) => d.received)) : null,
    used: days.length ? used : null,
    adjusted: days.length ? adjusted : null,
    adjustedShare: used > 0 ? round3((adjusted / used) * 100) : null,
    cost: price === null ? null : Math.round(used * price),
  };
}

export async function periodStock(db: PrismaClient, actor: AccessScope, range: Range) {
  checkRange(actor, range);
  const before = { ...previousRange(range.from, range.to), siteId: range.siteId };
  return { now: stockTotals(await reportDays(db, actor, range)), before: stockTotals(await reportDays(db, actor, before)) };
}

const vehicleKey = (l: IssueRow) => l.crusherRole ? `crusher:${l.siteId}:${crusherNameKey(l.crusherGroup ?? "")}:${l.crusherRole}` : l.meterKey || (l.assetId ? `#${l.assetId}` : "");
export const vehicleName = (l: IssueRow) => l.crusherRole ? l.purpose : [l.type || l.purpose, l.registration].filter(Boolean).join(" ") || "Not named";

function consumption(lines: IssueRow[]) {
  const litres = sum(lines.map((l) => l.litres));
  // A rate only uses the fills that have something to divide by.
  const per = (value: (l: IssueRow) => number | null) => {
    const measured = lines.filter((l) => !l.crusherRole && (value(l) ?? 0) > 0);
    return ratio(sum(measured.map((l) => l.litres)), sum(measured.map(value)));
  };
  return {
    litres,
    perHour: per((l) => (l.meterUnit === "hours" ? l.run : null)),
    perKm: per((l) => (l.meterUnit === "km" ? l.run : null)),
    perTrip: per((l) => l.trips),
    perTonne: per((l) => l.tonnage),
  };
}

const ranked = (lines: IssueRow[], name: (l: IssueRow) => string) =>
  [...Map.groupBy(lines, name)].map(([label, members]) => ({ label, ...consumption(members) })).sort((a, b) => b.litres - a.litres);

export async function usage(db: PrismaClient, actor: AccessScope, range: Range, now = today()) {
  const lines = await issueLines(db, actor, range);
  const before = await issueLines(db, actor, { ...previousRange(range.from, range.to), siteId: range.siteId });
  const vehicles = [...Map.groupBy(lines, (l) => vehicleKey(l) || vehicleName(l))]
    .map(([key, members]) => ({
      key,
      name: vehicleName(members[members.length - 1]),
      ...consumption(members),
      /** The reports behind the figure, newest first. */
      reports: [...new Map(members.map((l) => [`${l.siteId}/${l.date}`, { siteId: l.siteId, site: l.site, date: l.date }])).values()].reverse().slice(0, 31),
    }))
    .sort((a, b) => b.litres - a.litres);

  const recent = await issueLines(db, actor, lastDays(60, range.siteId, now));
  const measured = recent.filter((l) => vehicleKey(l) && (l.run ?? 0) > 0 && l.litres > 0);
  const over = (await getSettings(db)).unusualPercent / 100;
  const unusual = [...Map.groupBy(measured, (l) => `${vehicleKey(l)} ${l.meterUnit}`).values()].flatMap((members) => {
    const found = unusualRate(members.map((l) => ({ date: l.date, rate: round3(l.litres / l.run!) })), over);
    const latest = members[members.length - 1];
    return found ? [{ key: `${vehicleKey(latest)} ${latest.meterUnit}`, name: vehicleName(latest), unit: latest.meterUnit === "km" ? "km" : "hour", siteId: latest.siteId, ...found }] : [];
  });

  return {
    total: consumption(lines), previous: consumption(before), entries: lines.length,
    bySite: ranked(lines, (l) => l.site), byType: ranked(lines, (l) => l.crusherRole ? "Crusher group" : l.type || "Not a machine"), vehicles, unusual,
  };
}

const rate = (lines: IssueRow[]) => {
  const machines = lines.filter(l => l.crusherRole !== "fuel");
  return machines.length ? Math.round((machines.filter(l => l.breakdown).length / machines.length) * 100) : null;
};
const local = (at: Date) => today(at);

export async function fleet(db: PrismaClient, actor: AccessScope, range: Range, now = today()) {
  const lines = await issueLines(db, actor, range);
  const before = await issueLines(db, actor, { ...previousRange(range.from, range.to), siteId: range.siteId });

  const month = await issueLines(db, actor, lastDays(30, range.siteId, now));
  const repeats = [...Map.groupBy(month.filter((l) => l.breakdown && vehicleKey(l)), vehicleKey)]
    .map(([key, members]) => ({ key, name: vehicleName(members[0]), days: new Set(members.map((l) => l.date)).size }))
    .filter((v) => v.days >= 3);

  const { warningDays } = await getSettings(db);
  let machines: { idle: { id: number; name: string; site: string }[]; expired: number; due: number } | null = null;
  if (actor.permissions.has("asset.view")) {
    const assets = await listAssets(db, actor, { siteId: range.siteId });
    const fortnight = await issueLines(db, actor, lastDays(14, range.siteId, now));
    const usedIds = new Set(fortnight.map((l) => l.assetId));
    const usedKeys = new Set(fortnight.map((l) => l.meterKey));
    const documents = assets.flatMap((a) => dueDocuments({ ...a, taxOn: a.taxLifetime ? null : a.taxOn }, now, addDays(now, warningDays)));
    machines = {
      idle: assets
        .filter((a) => !usedIds.has(a.id) && !(registrationKey(a.registration) && usedKeys.has(registrationKey(a.registration))))
        .map((a) => ({ id: a.id, name: [a.type, a.registration || a.model].filter(Boolean).join(" "), site: a.site })),
      expired: documents.filter((d) => d.expired).length,
      due: documents.filter((d) => !d.expired).length,
    };
  }

  return { breakdownRate: rate(lines), previousRate: rate(before), repeats, machines, warningDays, discipline: await discipline(db, actor, range, now) };
}

/** Missing, late and after-the-lock entries. */
async function discipline(db: PrismaClient, actor: AccessScope, range: Range, now: string) {
  requirePermission(actor, "report.view");
  const sites = await db.site.findMany({
    where: { id: siteWhere(actor, range.siteId), active: true },
    orderBy: { name: "asc" },
    include: { reports: { where: { reportDate: new Date(`${now}T00:00:00Z`), deletedAt: null }, select: { id: true } } },
  });
  const reports = await reportDays(db, actor, range);
  const late = reports.filter((r) => local(r.createdAt) > addDays(r.date, 1));

  const edits = await db.auditLog.findMany({
    where: {
      siteId: siteWhere(actor, range.siteId),
      action: { in: ["report.changed", "stock.adjusted", "report.removed"] },
      at: { gte: new Date(`${range.from}T00:00:00+05:30`), lte: new Date(`${range.to}T23:59:59+05:30`) },
    },
    select: { subjectId: true, at: true },
  });
  const dates = await db.dailyReport.findMany({
    where: { id: { in: edits.map((e) => Number(e.subjectId)) } },
    select: { id: true, reportDate: true },
  });
  const dateOf = new Map(dates.map((r) => [String(r.id), day(r.reportDate)]));

  const { lockDays } = await getSettings(db);
  return {
    missing: sites.filter((s) => !s.reports.length).map((s) => ({ siteId: s.id, site: s.name })),
    late: late.map((r) => ({ siteId: r.siteId, site: r.site, date: r.date })),
    afterLock: edits.filter((e) => local(e.at) > addDays(dateOf.get(e.subjectId) ?? local(e.at), lockDays)).length,
  };
}
