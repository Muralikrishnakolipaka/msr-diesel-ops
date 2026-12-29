// Spreadsheet rows. Text is always written as text, so nothing typed into the app can run as a formula.
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { drilledFeet, vehicleCategoryLabel } from "../domain/report";
import { ledger } from "./overview";
import { getReport } from "./reports";

export type Cell = { value: string; type: StringConstructor; fontWeight?: "bold" } | { value: number; type: NumberConstructor } | null;

const text = (value: string): Cell => ({ value, type: String });
const heading = (value: string): Cell => ({ value, type: String, fontWeight: "bold" });
const number = (value: number | null): Cell => (value === null ? null : { value, type: Number });

export async function reportSheet(db: PrismaClient, actor: AccessScope, siteId: number, date: string): Promise<Cell[][]> {
  requirePermission(actor, "report.export");
  const { site, report, fields } = await getReport(db, actor, siteId, date);
  if (!report) throw new Refused("There is no report for that day.");
  const columns = ["Vehicle", "Registration", "Vehicle Category", "HSD (L)", "SMR", "CMR", "Hrs/Km", "Unit", "Holes", "Depth (ft)", "Feet", "Trips", "Tonnage", "Breakdown", "Remarks", "Shift"];
  const lineFields = fields.filter((f) => f.entity === "line");
  await record(db, { actor, action: "export.daily_report", subjectType: "daily_report", subjectId: String(report.id), siteId, after: { date } });
  return [
    [heading("Daily working report"), text(site.name), text(date), text(report.status)],
    [],
    [...columns, ...lineFields.map((f) => f.label)].map(heading),
    ...report.lines.map((l) => [
      text(l.vehicle), text(l.registration), text(vehicleCategoryLabel(l.vehicleCategory)), number(l.crusherRole && l.crusherRole !== "fuel" ? null : l.litres), number(l.startMeter), number(l.closeMeter), number(l.worked), text(l.meterUnit),
      number(l.holes), number(l.holeDepthFt), number(drilledFeet(l)), number(l.trips), number(l.tonnage), text(l.breakdown ? "Yes" : ""), text(l.remarks), text(l.shift ?? ""), ...lineFields.map((f) => text(l.custom[f.id] ?? "")),
    ]),
    [],
    [heading("Opening"), number(report.opening)],
    [heading("Received"), number(report.received)],
    [heading("Adjustment"), number(report.adjustment)],
    [heading("Used"), number(report.used)],
    [heading("Balance"), number(report.closing)],
    [heading("Remarks"), text(report.remarks)],
    ...fields.filter((f) => f.entity === "report" && report.custom[f.id]).map((f) => [heading(f.label), text(report.custom[f.id])]),
  ];
}

export async function ledgerSheet(db: PrismaClient, actor: AccessScope, siteId: number, from?: string, to?: string) {
  requirePermission(actor, "report.export");
  const book = await ledger(db, actor, siteId, from, to);
  await record(db, { actor, action: "export.ledger", subjectType: "site", subjectId: String(siteId), siteId, after: { from: book.from, to: book.to } });
  const rows: Cell[][] = [
    [heading("Diesel ledger"), text(book.site.name), text(`${book.from} to ${book.to}`)],
    [],
    ["Date", "Opening", "Received", "Used", "Adjustment", "Balance", "Status"].map(heading),
    ...book.rows.map((r) => [text(r.date), number(r.opening), number(r.received), number(r.used), number(r.adjustment), number(r.closing), text(r.status)]),
  ];
  return { rows, code: book.site.code, from: book.from, to: book.to };
}
