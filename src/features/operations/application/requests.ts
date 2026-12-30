// Changes a supervisor may not make themselves: after submitting, or outside the entry hours.
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import type { Place } from "../domain/entry";
import { changes, isDate, type Snapshot, today, vehicleCategoryLabel, specialVehicleName } from "../domain/report";
import { reportInput, requireVehicleEntries, type ReportInput } from "./input";
import { placeColumns, requirePlace, saveReport, validateSelections } from "./reports";
import { lockSite } from "./stock-ledger";
import { requireDprCoverage } from "./dpr-roster";

const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
const day = (date: Date) => date.toISOString().slice(0, 10);

function requireSite(actor: AccessScope, siteId: number) {
  if (!coversSites(actor, [siteId])) throw new Refused("That site is not one of yours.");
}

export async function requestChange(
  db: PrismaClient, actor: AccessScope, siteId: number, date: string, raw: ReportInput, where: Place | null,
) {
  requirePermission(actor, "report.create");
  requireSite(actor, siteId);
  if (!isDate(date) || date > today()) throw new Refused("Choose today or an earlier day.");
  const input = reportInput.parse(raw);
  if (input.reason.length < 3) throw new Refused("Say why this change is needed.");
  const place = requirePlace(actor, where);

  await db.$transaction(async (tx) => {
    await lockSite(tx, siteId);
    const site = await tx.site.findUniqueOrThrow({ where: { id: siteId } });
    if (!site.active) throw new Refused("This site is closed.");
    if (site.openingDate && date < day(site.openingDate)) throw new Refused("This is before the site's stock starts.");
    const live = await tx.dailyReport.findFirst({ where: { siteId, reportDate: asDate(date), deletedAt: null }, include: { lines: true } });
    if ((live?.version ?? null) !== input.version) throw new Refused("This report changed after you opened it. Reload and try again.");
    if (input.lines.some((l) => l.id !== null && !live?.lines.some((own) => own.id === l.id && !own.deletedAt))) {
      throw new Refused("A line does not belong to this report. Reload the page.");
    }
    const existing = live?.lines.filter((line) => !line.deletedAt) ?? [];
    requireVehicleEntries(input.lines, existing);
    await validateSelections(tx, siteId, date, input.lines, existing);
    await requireDprCoverage(tx, siteId, date, input.lines);
    if (await tx.changeRequest.count({ where: { siteId, reportDate: asDate(date), status: "pending" } })) {
      throw new Refused("A change request for this day is already waiting.");
    }
    const request = await tx.changeRequest.create({
      data: {
        siteId, reportDate: asDate(date), reason: input.reason, payload: input, requestedBy: actor.userId, requestedByName: actor.userName,
        lat: place?.lat, lng: place?.lng, accuracy: place?.accuracy,
      },
    });
    await record(tx, { actor, action: "request.sent", subjectType: "change_request", subjectId: String(request.id), siteId, after: { Day: date, Reason: input.reason } });
  });
}

/** Approving writes the report as asked, as a submitted one; it fails if the report has changed since. */
export async function decideRequest(db: PrismaClient, actor: AccessScope, id: number, approve: boolean, note = "") {
  requirePermission(actor, "report.verify");
  const request = await db.changeRequest.findUnique({ where: { id } });
  if (!request) throw new Refused("That request does not exist.");
  requireSite(actor, request.siteId);
  const decision = { decidedByName: actor.userName, decidedAt: new Date(), decisionNote: note.trim().slice(0, 300) || null };
  const audited = { actor, subjectType: "change_request", subjectId: String(id), siteId: request.siteId };
  const taken = () => new Refused("This request has already been decided.");
  if (request.status !== "pending") throw taken();

  if (!approve) {
    await db.$transaction(async (tx) => {
      const { count } = await tx.changeRequest.updateMany({ where: { id, status: "pending" }, data: { ...decision, status: "rejected" } });
      if (!count) throw taken();
      await record(tx, { ...audited, action: "request.rejected", after: { Note: decision.decisionNote } });
    });
    return;
  }

  const input = reportInput.parse(request.payload);
  const place = request.lat === null || request.lng === null ? null : { lat: Number(request.lat), lng: Number(request.lng), accuracy: request.accuracy ?? 0 };
  await saveReport(db, actor, request.siteId, day(request.reportDate), { ...input, reason: `Asked by ${request.requestedByName}: ${request.reason}`.slice(0, 300) }, {
    approving: async (tx, reportId) => {
      const { count } = await tx.changeRequest.updateMany({ where: { id, status: "pending" }, data: { ...decision, status: "approved" } });
      if (!count) throw taken();
      const report = await tx.dailyReport.findUniqueOrThrow({ where: { id: reportId } });
      await tx.dailyReport.update({
        where: { id: reportId },
        data: {
          ...placeColumns(place),
          ...(report.status === "draft" ? { status: "submitted", submittedBy: request.requestedByName, submittedAt: request.createdAt } : {}),
        },
      });
      await record(tx, { ...audited, action: "request.approved", after: { Note: decision.decisionNote } });
    },
  });
}

type Current = Summarised & { opening: number; openingTyped: number | null; usedTyped: number | null; balanceTyped: number | null };

type Summarised = Pick<ReportInput, "received" | "pricePerLitre" | "tripsDay" | "tripsNight" | "tonnageDay" | "tonnageNight" | "remarks"> & {
  openingLitres?: number | null;
  usedLitres?: number | null;
  balanceLitres?: number | null;
  lines: ReportInput["lines"];
};

/** A report's entered figures as label and value, for showing what a request would change. */
export function summarise(report: Summarised | null, types: ReadonlyMap<number, string>): Snapshot {
  if (!report) return {};
  const entries: [string, string | number | null | undefined][] = [
    ["Diesel in tank at start", report.openingLitres], ["Used, typed", report.usedLitres], ["Balance, typed", report.balanceLitres],
    ["Diesel received", report.received], ["Price per litre", report.pricePerLitre], ["Day trips", report.tripsDay],
    ["Night trips", report.tripsNight], ["Day tonnage", report.tonnageDay], ["Night tonnage", report.tonnageNight], ["Remarks", report.remarks || null],
    ...report.lines.map((l, i): [string, string] => [
      l.id === null ? `New line ${i + 1}` : `Line ${l.id}`,
      [
        specialVehicleName(l) ?? (l.vehicleTypeId === null ? (l.assetId != null ? "Registered machine" : l.purpose) : types.get(l.vehicleTypeId)), l.registration, vehicleCategoryLabel(l.vehicleCategory), `${l.litres} L`,
        l.startMeter !== null && `start ${l.startMeter}`, l.closeMeter !== null && `close ${l.closeMeter}`,
        l.run !== null && `${l.run} ${l.meterUnit}`, l.holes !== null && `${l.holes} holes x ${l.holeDepthFt ?? "?"} ft`,
        l.trips !== null && `${l.trips} trips`, l.tonnage !== null && `${l.tonnage} t`, l.breakdown && "breakdown", l.shift && `${l.shift} shift`, l.remarks,
      ].filter(Boolean).join(", "),
    ]),
  ];
  return Object.fromEntries(entries.filter((e): e is [string, string | number] => e[1] !== null && e[1] !== undefined));
}

/** The requests for one day, newest first, each with what it would change in the report as it stands. */
export async function requestsFor(db: PrismaClient, actor: AccessScope, siteId: number, date: string, current: Current | null) {
  requirePermission(actor, "report.view");
  requireSite(actor, siteId);
  const found = await db.changeRequest.findMany({ where: { siteId, reportDate: asDate(date) }, orderBy: { id: "desc" }, take: 20 });
  const types = new Map((await db.listItem.findMany({ select: { id: true, label: true } })).map((t) => [t.id, t.label]));
  return found.map((r) => {
    const asked = reportInput.parse(r.payload);
    return {
      id: r.id, status: r.status, reason: r.reason, by: r.requestedByName, at: r.createdAt, note: r.decisionNote, decidedBy: r.decidedByName,
      place: r.lat === null || r.lng === null ? null : { lat: Number(r.lat), lng: Number(r.lng), accuracy: r.accuracy ?? 0 },
      // Stock figures are only sent when typed (the opening also on a site's first day).
      changes: r.status === "pending"
        ? changes(summarise(current && {
          ...current,
          openingLitres: asked.openingLitres === null ? current.openingTyped : current.opening,
          usedLitres: current.usedTyped,
          balanceLitres: current.balanceTyped,
        }, types), summarise(asked, types))
        : [],
    };
  });
}

export async function pendingRequests(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "report.verify");
  const found = await db.changeRequest.findMany({
    where: { status: "pending", ...(actor.sites === "all" ? {} : { siteId: { in: [...actor.sites] } }) },
    include: { site: true }, orderBy: { id: "asc" }, take: 200,
  });
  return found.map((r) => ({ id: r.id, siteId: r.siteId, site: r.site.name, date: day(r.reportDate), by: r.requestedByName, reason: r.reason }));
}
