import { isPaymentUser } from "@/features/identity/domain/permissions";
/** The day-to-day reports on the Reports tab. Each states who it is for and which permissions it needs. */
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import type { Permission } from "@/features/identity/domain/permissions";
import type { Cell } from "@/features/operations/application/export";
import { addDays, round3, stockFlags, sum, today, vehicleCategoryLabel } from "@/features/operations/domain/report";
import { paymentRows } from "@/features/payments/application/payments";
import { paymentPeriod } from "@/features/payments/domain/insights";
import { indianToday, toPaise } from "@/features/payments/domain/payment";
import { listAssets } from "@/features/plant/application/assets";
import { DOCUMENT_KEYS, DOCUMENTS, dueDocuments } from "@/features/plant/domain/expiry";
import { fleetSummary, PAPER_KEYS, PAPER_STATES, STATES } from "@/features/plant/domain/fleet-summary";
import { getSettings } from "@/features/settings/application/settings";
import { daysBetween, expectedDays } from "../domain/days";
import { change, previousRange, ratio } from "../domain/stats";
import { asDate, checkRange, day, issueLines, type IssueRow, type Range, reportDays, siteWhere } from "./data";
import { fleetRegister } from "./fleet-register";
import { fleet, stockOutlook, vehicleName } from "./insights";

export interface ReportColumn {
  label: string;
  numeric?: boolean;
}
export interface ReportRow {
  id: string;
  href?: string;
  cells: (string | number | null)[];
}
export interface DayReport {
  columns: ReportColumn[];
  rows: ReportRow[];
}
interface Entry {
  name: string;
  about: string;
  group: "Management" | "Office" | "Machines";
  noun: string;
  needs: Permission[];
  download: Permission;
  run: (db: PrismaClient, actor: AccessScope, range: Range, now: string) => Promise<DayReport>;
}

const text = (...labels: string[]): ReportColumn[] => labels.map((label) => ({ label }));
const numbers = (...labels: string[]): ReportColumn[] => labels.map((label) => ({ label, numeric: true }));
const report = (r: { siteId: number; date: string }) => `/reports/${r.siteId}/${r.date}`;
const local = (at: Date | null) => (at ? today(at) : null);
const STATUS = { draft: "Draft", submitted: "To check", verified: "Verified" } as const;

export async function siteStarts(db: PrismaClient, actor: AccessScope, siteId?: number) {
  requirePermission(actor, "report.view");
  const sites = await db.site.findMany({
    where: { id: siteWhere(actor, siteId), active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, openingDate: true, createdAt: true },
  });
  return sites.map((s) => ({ id: s.id, name: s.name, since: s.openingDate ? day(s.openingDate) : today(s.createdAt) }));
}

function work(lines: IssueRow[]) {
  const per = (value: (l: IssueRow) => number | null) => {
    const measured = lines.filter((l) => !l.crusherRole && (value(l) ?? 0) > 0);
    return ratio(sum(measured.map((l) => l.litres)), sum(measured.map(value)));
  };
  const machines = lines.filter((l) => l.crusherRole !== "fuel");
  return {
    litres: sum(lines.map((l) => l.litres)),
    trips: sum(lines.map((l) => l.trips)), tonnage: sum(lines.map((l) => l.tonnage)),
    perHour: per((l) => (l.meterUnit === "hours" ? l.run : null)), perKm: per((l) => (l.meterUnit === "km" ? l.run : null)), perTonne: per((l) => l.tonnage),
    breakdowns: machines.filter((l) => l.breakdown).length,
    breakdownRate: machines.length ? Math.round((machines.filter((l) => l.breakdown).length / machines.length) * 100) : null,
  };
}

/** Money is added in paise, then shown in rupees. */
const rupees = (rows: { amount: string }[]) => Number(rows.reduce((total, r) => total + (toPaise(r.amount) ?? BigInt(0)), BigInt(0))) / 100;

const REPORTS = {
  position: {
    name: "Diesel position", about: "What each tank holds, how long it lasts and when to order.", group: "Management", noun: "site", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      const [outlook, days] = await Promise.all([stockOutlook(db, actor, range.siteId, range.to), reportDays(db, actor, range)]);
      const bySite = Map.groupBy(days, (d) => d.siteId);
      return {
        columns: [...text("Site"), ...numbers("Left (L)", "Received (L)", "Used (L)", "Daily use (L)", "Days of cover"), ...text("Runs out", "Order by", "Last report")],
        rows: outlook.map((s) => {
          const own = bySite.get(s.siteId) ?? [];
          return {
            id: String(s.siteId), href: report({ siteId: s.siteId, date: s.asOf }),
            cells: [s.site, s.left, sum(own.map((d) => d.received)), sum(own.map((d) => d.used)), s.dailyUse, s.runOut?.cover ?? null, s.runOut?.date ?? null, s.runOut?.orderBy ?? null, s.asOf],
          };
        }),
      };
    },
  },
  sites: {
    name: "Site comparison", about: "Use, efficiency and breakdowns by site, against the period before.", group: "Management", noun: "site", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      const earlier = { ...previousRange(range.from, range.to), siteId: range.siteId };
      const [days, before, lines] = await Promise.all([reportDays(db, actor, range), reportDays(db, actor, earlier), issueLines(db, actor, range)]);
      return {
        columns: [...text("Site"), ...numbers("Days reported", "Used (L)", "Before (L)", "Change %", "L per hour", "L per tonne", "Trips", "Tonnage", "Breakdown %")],
        rows: [...Map.groupBy(days, (d) => d.siteId)].map(([siteId, own]) => {
          const used = sum(own.map((d) => d.used));
          const past = before.filter((d) => d.siteId === siteId);
          const was = past.length ? sum(past.map((d) => d.used)) : null;
          const w = work(lines.filter((l) => l.siteId === siteId));
          return {
            id: String(siteId), href: `/ledger?site=${siteId}&from=${range.from}&to=${range.to}`,
            cells: [own[0].site, own.length, used, was, change(used, was), w.perHour, w.perTonne, w.trips || sum(own.map((d) => d.trips)) || null, w.tonnage || sum(own.map((d) => d.tonnage)) || null, w.breakdownRate],
          };
        }),
      };
    },
  },
  daily: {
    name: "Day by day", about: "One row a day across the sites shown.", group: "Management", noun: "day", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      const [days, lines] = await Promise.all([reportDays(db, actor, range), issueLines(db, actor, range)]);
      const onDay = Map.groupBy(lines, (l) => l.date);
      return {
        columns: [...text("Date"), ...numbers("Sites reported", "Received (L)", "Used (L)", "Adjusted (L)", "Trips", "Tonnage", "Breakdowns")],
        rows: [...Map.groupBy(days, (d) => d.date)].reverse().map(([date, own]) => {
          const w = work(onDay.get(date) ?? []);
          return { id: date, cells: [date, own.length, sum(own.map((d) => d.received)), sum(own.map((d) => d.used)), sum(own.map((d) => d.adjustment)), w.trips || sum(own.map((d) => d.trips)), w.tonnage || sum(own.map((d) => d.tonnage)), w.breakdowns] };
        }),
      };
    },
  },
  cost: {
    name: "Diesel cost", about: "Litres used at the average price paid. Needs a price on received diesel.", group: "Management", noun: "site", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      const days = await reportDays(db, actor, range);
      return {
        columns: [...text("Site"), ...numbers("Received (L)", "Average price (₹)", "Bought (₹)", "Used (L)", "Cost of use (₹)")],
        rows: [...Map.groupBy(days, (d) => d.siteId)].map(([siteId, own]) => {
          const priced = own.filter((d) => d.pricePerLitre !== null && d.received > 0);
          const bought = sum(priced.map((d) => d.received * d.pricePerLitre!));
          const price = ratio(bought, sum(priced.map((d) => d.received)));
          const used = sum(own.map((d) => d.used));
          return { id: String(siteId), href: `/ledger?site=${siteId}&from=${range.from}&to=${range.to}`, cells: [own[0].site, sum(own.map((d) => d.received)), price, priced.length ? Math.round(bought) : null, used, price === null ? null : Math.round(used * price)] };
        }),
      };
    },
  },
  suppliers: {
    name: "Payments by supplier", about: "What was raised, approved and is still open with each supplier. Covers 92 days at most.", group: "Management", noun: "supplier", needs: ["payment.view"], download: "payment.export",
    run: async (db, actor, range) => {
      const rows = (await paymentRows(db, actor, range.siteId, paymentPeriod(indianToday(), range.from, range.to))).filter((r) => r.date >= range.from && r.date <= range.to);
      return {
        columns: [...text("Supplier"), ...numbers("Payments", "Raised (₹)", "Approved (₹)", "Waiting (₹)", "Held or sent back (₹)"), ...text("Last payment")],
        rows: [...Map.groupBy(rows, (r) => r.supplier)].map(([supplier, own]) => ({
          id: supplier,
          cells: [supplier, own.length, rupees(own), rupees(own.filter((r) => r.status === "approved")), rupees(own.filter((r) => r.status === "pending")), rupees(own.filter((r) => r.status === "held" || r.status === "clarification")), own.map((r) => r.date).sort().at(-1)!],
        })),
      };
    },
  },
  open: {
    name: "Payments still open", about: "Every payment waiting, held or sent back, whatever its date. Oldest first.", group: "Management", noun: "payment", needs: ["payment.view"], download: "payment.export",
    run: async (db, actor, range) => {
      const words: Record<string, string> = { pending: "Waiting", held: "Held", clarification: "Sent back" };
      const rows = (await paymentRows(db, actor, range.siteId, paymentPeriod(indianToday(), range.from, range.to))).filter((r) => r.status in words).sort((a, b) => a.date.localeCompare(b.date));
      return {
        columns: [...text("Date", "Supplier", "Site"), ...numbers("Amount (₹)"), ...text("Status"), ...numbers("Days open")],
        rows: rows.map((r, i) => ({ id: String(i), cells: [r.date, r.supplier, r.site, rupees([r]), words[r.status], Math.max(0, daysBetween(r.date, indianToday()))] })),
      };
    },
  },
  missing: {
    name: "Missing reports", about: "Site-days with no report, or one still in draft.", group: "Office", noun: "missing report", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range, now) => {
      const [sites, days] = await Promise.all([siteStarts(db, actor, range.siteId), reportDays(db, actor, range)]);
      const have = new Map(days.map((d) => [`${d.siteId}/${d.date}`, d.status]));
      return {
        columns: [...text("Date", "Site", "State"), ...numbers("Days ago")],
        rows: expectedDays(sites, range.from, range.to, now).filter((e) => (have.get(`${e.siteId}/${e.date}`) ?? "draft") === "draft").reverse()
          .map((e) => ({ id: `${e.siteId}/${e.date}`, href: report(e), cells: [e.date, e.site, have.has(`${e.siteId}/${e.date}`) ? "Draft only" : "No report", daysBetween(e.date, now)] })),
      };
    },
  },
  entries: {
    name: "Report register", about: "Who sent each report, how late it was and who checked it.", group: "Office", noun: "report", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => ({
      columns: [...text("Date", "Site", "Status", "Sent by", "Sent on"), ...numbers("Days late"), ...text("Checked by")],
      rows: (await reportDays(db, actor, range)).reverse().map((r) => ({
        id: String(r.id), href: report(r),
        cells: [r.date, r.site, STATUS[r.status], r.submittedBy, local(r.submittedAt), r.submittedAt ? Math.max(0, daysBetween(r.date, today(r.submittedAt))) : null, r.verifiedBy],
      })),
    }),
  },
  people: {
    name: "Entries by person", about: "How many reports each person sent, and how many came after the day.", group: "Office", noun: "person", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      const sent = (await reportDays(db, actor, range)).filter((r) => r.submittedBy && r.submittedAt);
      return {
        columns: [...text("Person"), ...numbers("Reports", "Sites", "Sent late", "Late %", "Checked"), ...text("Last sent")],
        rows: [...Map.groupBy(sent, (r) => r.submittedBy!)].map(([person, own]) => {
          const late = own.filter((r) => today(r.submittedAt!) > r.date).length;
          return { id: person, cells: [person, own.length, new Set(own.map((r) => r.siteId)).size, late, Math.round((late / own.length) * 100), own.filter((r) => r.status === "verified").length, own.map((r) => today(r.submittedAt!)).sort().at(-1)!] };
        }),
      };
    },
  },
  typed: {
    name: "Typed stock figures", about: "Days where a typed opening, used or balance differs from the calculated one.", group: "Office", noun: "day", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      checkRange(actor, range);
      const num = (v: { toString(): string } | null) => (v === null ? null : Number(v));
      const found = await db.dailyReport.findMany({
        where: { deletedAt: null, siteId: siteWhere(actor, range.siteId), reportDate: { gte: asDate(range.from), lte: asDate(range.to) }, OR: [{ openingTyped: { not: null } }, { usedTyped: { not: null } }, { balanceTyped: { not: null } }] },
        orderBy: { reportDate: "desc" }, include: { site: { select: { name: true } }, lines: { where: { deletedAt: null }, select: { litres: true } } },
      });
      const rows = await Promise.all(found.map(async (r) => {
        // What the day before closed at; only a typed opening needs it.
        const previous = r.openingTyped === null ? null : await db.dailyReport.findFirst({ where: { siteId: r.siteId, deletedAt: null, reportDate: { lt: r.reportDate } }, orderBy: { reportDate: "desc" }, select: { closing: true } });
        const flags = stockFlags({ openingTyped: num(r.openingTyped), usedTyped: num(r.usedTyped), balanceTyped: num(r.balanceTyped), opening: Number(r.opening), received: Number(r.received), adjustment: Number(r.adjustment), used: Number(r.used) },
          previous ? Number(previous.closing) : null, sum(r.lines.map((l) => Number(l.litres))));
        return flags.map((flag, i) => ({ id: `${r.id}-${i}`, href: report({ siteId: r.siteId, date: day(r.reportDate) }), cells: [day(r.reportDate), r.site.name, flag, r.submittedBy] }));
      }));
      return { columns: text("Date", "Site", "Difference", "Sent by"), rows: rows.flat() };
    },
  },
  adjustments: {
    name: "Stock adjustments", about: "Litres added or taken off after a dip, with the reason given.", group: "Office", noun: "adjustment", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      checkRange(actor, range);
      const found = await db.stockAdjustment.findMany({
        where: { report: { deletedAt: null, siteId: siteWhere(actor, range.siteId), reportDate: { gte: asDate(range.from), lte: asDate(range.to) } } },
        orderBy: { id: "desc" }, include: { report: { select: { siteId: true, reportDate: true, site: { select: { name: true } } } } },
      });
      return {
        columns: [...text("Date", "Site"), ...numbers("Litres"), ...text("Reason", "Recorded on")],
        rows: found.map((a) => ({ id: String(a.id), href: report({ siteId: a.report.siteId, date: day(a.report.reportDate) }), cells: [day(a.report.reportDate), a.report.site.name, Number(a.litres), a.reason, today(a.createdAt)] })),
      };
    },
  },
  requests: {
    name: "Change requests", about: "Corrections supervisors asked for and what was decided.", group: "Office", noun: "request", needs: ["dashboard.view", "report.view", "report.verify"], download: "report.export",
    run: async (db, actor, range) => {
      checkRange(actor, range);
      const words = { pending: "Waiting", approved: "Approved", rejected: "Rejected" };
      const found = await db.changeRequest.findMany({
        where: { siteId: siteWhere(actor, range.siteId), reportDate: { gte: asDate(range.from), lte: asDate(range.to) } }, orderBy: { id: "desc" }, include: { site: { select: { name: true } } },
      });
      return {
        columns: [...text("Date", "Site", "Asked by", "Reason", "Decision", "Decided by"), ...numbers("Hours to decide")],
        rows: found.map((r) => ({
          id: String(r.id), href: report({ siteId: r.siteId, date: day(r.reportDate) }),
          cells: [day(r.reportDate), r.site.name, r.requestedByName, r.reason, words[r.status], r.decidedByName, r.decidedAt ? Math.round((r.decidedAt.getTime() - r.createdAt.getTime()) / 360_000) / 10 : null],
        })),
      };
    },
  },
  fleet: {
    name: "Vehicles by category", about: "Every category with what is working, broken down or idle, and how the papers stand.", group: "Machines", noun: "category", needs: ["asset.view"], download: "report.export",
    run: async (db, actor, range, now) => {
      const { rows } = fleetSummary(await fleetRegister(db, actor, range.siteId, now));
      return {
        columns: [...text("Category"), ...numbers("Total", ...Object.values(STATES), ...DOCUMENT_KEYS.flatMap((key) => PAPER_KEYS.map((p) => `${DOCUMENTS[key]} ${PAPER_STATES[p].toLowerCase()}`)))],
        rows: rows.map((r) => ({
          id: r.category, href: `/analytics/vehicles?${new URLSearchParams({ type: r.category, ...(range.siteId ? { site: String(range.siteId) } : {}) })}`,
          cells: [r.category, r.total, ...Object.values(r.states), ...DOCUMENT_KEYS.flatMap((key) => PAPER_KEYS.map((p) => r.papers[key][p]))],
        })),
      };
    },
  },
  efficiency: {
    name: "Machine efficiency", about: "Litres per hour or km for each machine, against others of its type.", group: "Machines", noun: "machine", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      const lines = (await issueLines(db, actor, range)).filter((l) => !l.crusherRole && (l.run ?? 0) > 0 && l.litres > 0);
      const typeRate = new Map([...Map.groupBy(lines, (l) => `${l.type}/${l.meterUnit}`)].map(([key, own]) => [key, { rate: ratio(sum(own.map((l) => l.litres)), sum(own.map((l) => l.run))), machines: new Set(own.map((l) => l.meterKey)).size }]));
      return {
        columns: [...text("Machine", "Type", "Site"), ...numbers("Litres", "Run"), ...text("Unit"), ...numbers("L per unit", "Type average", "Over average %")],
        rows: [...Map.groupBy(lines, (l) => `${l.meterKey || vehicleName(l)}/${l.meterUnit}`)].map(([key, own]) => {
          const last = own[own.length - 1];
          const litres = sum(own.map((l) => l.litres));
          const run = sum(own.map((l) => l.run));
          const rate = ratio(litres, run);
          const type = typeRate.get(`${last.type}/${last.meterUnit}`)!;
          // One machine of a type has nothing to be compared with.
          const usual = type.machines > 1 ? type.rate : null;
          return { id: key, href: report(last), cells: [last.registration || vehicleName(last), last.type || "Not a machine", last.site, litres, run, last.meterUnit === "km" ? "km" : "hour", rate, usual, change(rate, usual)] };
        }),
      };
    },
  },
  breakdowns: {
    name: "Breakdowns", about: "Every machine marked as broken down, with the remark.", group: "Machines", noun: "breakdown", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => ({
      columns: text("Date", "Machine", "Type", "Site", "Shift", "Remark"),
      rows: (await issueLines(db, actor, range)).filter((l) => l.breakdown).reverse().map((l, i) => ({ id: String(i), href: report(l), cells: [l.date, l.registration || vehicleName(l), l.type || l.purpose, l.site, l.shift && (l.shift === "day" ? "Day" : "Night"), l.remarks] })),
    }),
  },
  hired: {
    name: "Own and hired", about: "Diesel, trips and tonnage by own or hired machine and by shift.", group: "Machines", noun: "row", needs: ["dashboard.view", "report.view"], download: "report.export",
    run: async (db, actor, range) => {
      const lines = await issueLines(db, actor, range);
      return {
        columns: [...text("Site", "Machines", "Shift"), ...numbers("Entries", "Litres", "Trips", "Tonnage", "L per hour", "L per tonne")],
        rows: [...Map.groupBy(lines, (l) => `${l.siteId}/${l.category}/${l.shift}`)].map(([key, own]) => {
          const w = work(own);
          return { id: key, cells: [own[0].site, vehicleCategoryLabel(own[0].category) || "Not set", own[0].shift === "day" ? "Day" : own[0].shift === "night" ? "Night" : "Not set", own.length, w.litres, w.trips, w.tonnage, w.perHour, w.perTonne] };
        }),
      };
    },
  },
  idle: {
    name: "Idle machines", about: "In the register, but given no diesel in the last 14 days.", group: "Machines", noun: "machine", needs: ["dashboard.view", "report.view", "asset.view"], download: "report.export",
    run: async (db, actor, range, now) => ({
      columns: text("Machine", "Site"),
      rows: ((await fleet(db, actor, range, now)).machines?.idle ?? []).map((m) => ({ id: String(m.id), href: `/assets/${m.id}`, cells: [m.name || "No number", m.site || "No site"] })),
    }),
  },
  documents: {
    name: "Documents due", about: "Insurance, fitness, tax, permit and pollution papers expired or ending soon.", group: "Machines", noun: "document", needs: ["asset.view"], download: "report.export",
    run: async (db, actor, range, now) => {
      const { warningDays } = await getSettings(db);
      const assets = await listAssets(db, actor, { siteId: range.siteId });
      return {
        columns: [...text("Machine", "Type", "Site", "Document", "Valid until"), ...numbers("Days left"), ...text("State")],
        rows: assets.flatMap((a) => dueDocuments({ ...a, taxOn: a.taxLifetime ? null : a.taxOn }, now, addDays(now, warningDays)).map((d) => ({
          id: `${a.id}-${d.document}`, href: `/assets/${a.id}`, cells: [a.registration || a.chassis || "No number", a.type, a.site || "No site", d.document, d.date, daysBetween(now, d.date), d.expired ? "Expired" : "Due soon"],
        }))).sort((a, b) => Number(a.cells[5]) - Number(b.cells[5])),
      };
    },
  },
} satisfies Record<string, Entry>;

export type DayReportKey = keyof typeof REPORTS;
export const isDayReport = (key: string): key is DayReportKey => Object.hasOwn(REPORTS, key);
const allowed = (actor: AccessScope, entry: Entry) => !isPaymentUser(actor.roleName) && entry.needs.every((p) => actor.permissions.has(p));

/** The reports this person may open, in the order they are listed. */
export const dayReports = (actor: AccessScope) =>
  (Object.entries(REPORTS) as [DayReportKey, Entry][]).filter(([, entry]) => allowed(actor, entry))
    .map(([key, { name, about, group, noun, download }]) => ({ key, name, about, group, noun, download: actor.permissions.has(download) }));

export async function runDayReport(db: PrismaClient, actor: AccessScope, key: DayReportKey, range: Range, now = today()): Promise<DayReport> {
  if (isPaymentUser(actor.roleName)) throw new Refused();
  const entry: Entry = REPORTS[key];
  for (const permission of entry.needs) requirePermission(actor, permission);
  return entry.run(db, actor, range, now);
}

export async function dayReportSheet(db: PrismaClient, actor: AccessScope, key: string, range: Range): Promise<{ rows: Cell[][]; filename: string }> {
  if (!isDayReport(key)) throw new Refused("Choose a report from the list.");
  const entry: Entry = REPORTS[key];
  requirePermission(actor, entry.download);
  const { columns, rows } = await runDayReport(db, actor, key, range);
  await record(db, { actor, action: "export.day_report", subjectType: "report", subjectId: key, siteId: range.siteId, after: { from: range.from, to: range.to } });
  return {
    filename: `${key}-${range.from}-${range.to}.xlsx`,
    rows: [
      [{ value: entry.name, type: String, fontWeight: "bold" }, { value: `${range.from} to ${range.to}`, type: String }],
      [],
      columns.map((c) => ({ value: c.label, type: String, fontWeight: "bold" as const })),
      ...rows.map((r) => r.cells.map((c): Cell => (c === null || c === "" ? null : typeof c === "number" ? { value: round3(c) + 0, type: Number } : { value: c, type: String }))),
    ],
  };
}
