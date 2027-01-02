import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { customFor, listFields } from "@/features/fields/application/fields";
import type { FieldDefinition } from "@/features/fields/domain/custom";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import { flags, isDate, isLocked, type Line, type VehicleIdentity, meterKeyForLine, specialVehicleName, hasDuplicateVehicles, duplicateVehicleMessage, meterRun, type ReportStatus, type Snapshot, today, stockFlags, totals, vehicleCategoryLabel } from "../domain/report";
import { getSettings } from "@/features/settings/application/settings";
import { type Place, placeInput, timeNow, windowOpen } from "../domain/entry";
import { reportInput, requireVehicleEntries, validateVehicleRows, type ReportInput } from "./input";
import { lockSite, recalculate, type Tx } from "./stock-ledger";
import { assignedMachines, requireDprCoverage } from "./dpr-roster";

const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
const num = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));

function requireSite(actor: AccessScope, siteId: number) {
  if (!coversSites(actor, [siteId])) throw new Refused("That site is not one of yours.");
}

function requireDate(date: string) {
  if (!isDate(date)) throw new Refused("That is not a date.");
  if (date > today()) throw new Refused("A report cannot be dated in the future.");
}

/** Those who cannot verify are the supervisors: held to the entry hours, and unable to change what they have submitted. */
export const isSupervisor = (actor: AccessScope) => !actor.permissions.has("report.verify");

async function requireOpen(db: PrismaClient, actor: AccessScope) {
  if (!isSupervisor(actor)) return;
  const { entryFrom, entryTo } = await getSettings(db);
  if (!windowOpen(timeNow(), entryFrom, entryTo)) {
    throw new Refused(`Entry is open from ${entryFrom} to ${entryTo}. Send a change request instead.`);
  }
}

/** A supervisor's submission must say where it was made. */
export function requirePlace(actor: AccessScope, place: Place | null) {
  if (!place) {
    if (isSupervisor(actor)) throw new Refused("Your location is needed to submit. Allow location for this site and try again.");
    return null;
  }
  return placeInput.parse(place);
}

export const placeColumns = (place: Place | null) => ({
  submitLat: place?.lat ?? null, submitLng: place?.lng ?? null, submitAccuracy: place?.accuracy ?? null,
});

async function requireUnlocked(db: PrismaClient, actor: AccessScope, date: string) {
  if (actor.permissions.has("report.edit_locked")) return;
  const { lockDays } = await getSettings(db);
  if (isLocked(date, today(), lockDays)) {
    throw new Refused(`Reports older than ${lockDays} days are locked. Ask an administrator.`);
  }
}

const withDetail = {
  lines: { where: { deletedAt: null }, orderBy: { position: "asc" }, include: { vehicleType: true, asset: { select: { make: true, model: true } } } },
  adjustments: { orderBy: { id: "asc" } },
} satisfies Prisma.DailyReportInclude;

type StoredReport = Prisma.DailyReportGetPayload<{ include: typeof withDetail }>;

function present(report: StoredReport) {
  return {
    id: report.id,
    version: report.version,
    status: report.status as ReportStatus,
    received: Number(report.received),
    pricePerLitre: num(report.pricePerLitre),
    used: Number(report.used),
    adjustment: Number(report.adjustment),
    opening: Number(report.opening),
    closing: Number(report.closing),
    openingTyped: num(report.openingTyped),
    usedTyped: num(report.usedTyped),
    balanceTyped: num(report.balanceTyped),
    tripsDay: report.tripsDay,
    tripsNight: report.tripsNight,
    tonnageDay: num(report.tonnageDay),
    tonnageNight: num(report.tonnageNight),
    remarks: report.remarks,
    custom: (report.custom ?? {}) as Record<string, string>,
    submittedBy: report.submittedBy,
    place: report.submitLat === null || report.submitLng === null
      ? null
      : { lat: Number(report.submitLat), lng: Number(report.submitLng), accuracy: report.submitAccuracy ?? 0 },
    verifiedBy: report.verifiedBy,
    adjustments: report.adjustments.map((a) => ({ id: a.id, litres: Number(a.litres), reason: a.reason })),
    lines: report.lines.map(
      (l): Line & { vehicle: string; typed: boolean; worked: number | null; custom: Record<string, string> } => ({
        id: l.id,
        assetId: l.assetId,
        custom: (l.custom ?? {}) as Record<string, string>,
        vehicleTypeId: l.vehicleTypeId,
        purpose: l.purpose,
        registration: l.registration,
        manualVehicleName: l.manualVehicleName,
        crusherGroup: l.crusherGroup,
        crusherRole: l.crusherRole,
        litres: Number(l.litres),
        startMeter: num(l.startMeter),
        closeMeter: num(l.closeMeter),
        run: l.runTyped ? num(l.run) : null,
        worked: num(l.run),
        typed: l.runTyped,
        meterUnit: l.meterUnit,
        holes: l.holes,
        holeDepthFt: num(l.holeDepthFt),
        trips: l.trips,
        tonnage: num(l.tonnage),
        breakdown: l.breakdown,
        remarks: l.remarks,
        shift: l.shift,
        vehicleCategory: l.vehicleCategory,
        vehicle: specialVehicleName(l) ?? l.vehicleType?.label ?? (l.asset ? [l.asset.make, l.asset.model].filter(Boolean).join(" ") || "Machine" : l.purpose ?? ""),
      }),
    ),
  };
}

export type ReportView = ReturnType<typeof present>;

/** Each registration's last closing reading at this site before the date. */
async function lastReadings(db: PrismaClient | Tx, siteId: number, date: string) {
  // The database keeps only the newest line per machine; a year of lines never leaves it. Values are bound, not joined into the text.
  const rows = await db.$queryRaw<{ meterKey: string; closeMeter: unknown }[]>`
    SELECT meterKey, closeMeter FROM (
      SELECT l.meterKey, l.closeMeter, ROW_NUMBER() OVER (PARTITION BY l.meterKey ORDER BY r.reportDate DESC, l.position DESC) AS newest
      FROM issue_line l JOIN daily_report r ON r.id = l.reportId
      WHERE r.siteId = ${siteId} AND r.reportDate < ${asDate(date)} AND r.deletedAt IS NULL
        AND l.deletedAt IS NULL AND l.meterKey <> '' AND l.closeMeter IS NOT NULL
    ) AS ranked WHERE newest = 1`;
  return new Map(rows.map((r) => [r.meterKey, Number(r.closeMeter)]));
}

/** Everything the report screen needs, including what it would start from if not yet written. */
export async function getReport(db: PrismaClient, actor: AccessScope, siteId: number, date: string) {
  requirePermission(actor, "report.view");
  requireSite(actor, siteId);
  requireDate(date);

  const site = await db.site.findUniqueOrThrow({ where: { id: siteId } });
  const found = await db.dailyReport.findFirst({ where: { siteId, reportDate: asDate(date), deletedAt: null }, include: withDetail });
  const previous = await db.dailyReport.findFirst({
    where: { siteId, deletedAt: null, reportDate: { lt: asDate(date) } },
    orderBy: { reportDate: "desc" },
  });
  // Only new reports get a suggestion. If the previous report omitted its price,
  // find the nearest earlier recorded price at this same site, ignoring removed days.
  const lastPriced = !found && previous
    ? previous.pricePerLitre !== null ? previous : await db.dailyReport.findFirst({
        where: { siteId, deletedAt: null, reportDate: { lt: asDate(date) }, pricePerLitre: { not: null } },
        orderBy: { reportDate: "desc" },
        select: { reportDate: true, pricePerLitre: true },
      })
    : null;
  const previousPrice = lastPriced?.pricePerLitre != null
    ? { pricePerLitre: Number(lastPriced.pricePerLitre), date: lastPriced.reportDate.toISOString().slice(0, 10) }
    : null;
  const lastClose = await lastReadings(db, siteId, date);
  const report = found ? present(found) : null;

  /** What the day before left, or the site's own opening on its first day. */
  const carried = previous ? Number(previous.closing) : num(site.openingLitres);

  return {
    site: { id: site.id, name: site.name, code: site.code, active: site.active },
    date,
    report,
    openingDate: site.openingDate?.toISOString().slice(0, 10) ?? null,
    /** The calculated opening; null when this would be the site's first report. */
    opening: carried,
    previousPrice,
    lastClose: Object.fromEntries(lastClose),
    machines: await assignedMachines(db, siteId, date),
    fields: await listFields(db),
    flags: report
      ? [...flags(report.lines, report, lastClose), ...stockFlags(report, previous ? carried : null, totals(report.lines).used)]
      : [],
    locked: isLocked(date, today(), (await getSettings(db)).lockDays) && !actor.permissions.has("report.edit_locked"),
  };
}

/** A report as label and value, so history can say what changed in words. */
function snapshot(report: ReportView | null, fields: readonly FieldDefinition[]): Snapshot | undefined {
  if (!report) return undefined;
  const named = (values: Record<string, string>) => fields.filter((f) => values[f.id]).map((f) => `${f.label}: ${values[f.id]}`);
  const entries: [string, string | number | null][] = [
    ["Status", report.status],
    ["Opening", report.opening],
    ["Diesel received", report.received],
    ["Used, typed", report.usedTyped],
    ["Balance, typed", report.balanceTyped],
    ["Price per litre", report.pricePerLitre],
    ["Day trips", report.tripsDay],
    ["Night trips", report.tripsNight],
    ["Day tonnage", report.tonnageDay],
    ["Night tonnage", report.tonnageNight],
    ["Remarks", report.remarks || null],
    ...named(report.custom).map((value): [string, string] => [value.split(":")[0], value.slice(value.indexOf(":") + 2)]),
    ...report.adjustments.map((a): [string, string] => [`Adjustment ${a.id}`, `${a.litres} L: ${a.reason}`]),
    ...report.lines.map((l): [string, string] => [
      `Line ${l.id}`,
      [
        l.vehicle, l.registration, vehicleCategoryLabel(l.vehicleCategory), `${l.litres} L`,
        l.startMeter !== null && `start ${l.startMeter}`,
        l.closeMeter !== null && `close ${l.closeMeter}`,
        l.worked !== null && `${l.worked} ${l.meterUnit}`,
        l.holes !== null && `${l.holes} holes x ${l.holeDepthFt ?? "?"} ft`,
        l.trips !== null && `${l.trips} trips`,
        l.tonnage !== null && `${l.tonnage} t`,
        l.breakdown && "breakdown",
        l.shift && `${l.shift} shift`,
        l.remarks,
        ...named(l.custom),
      ].filter(Boolean).join(", "),
    ]),
  ];
  return Object.fromEntries(entries.filter((entry): entry is [string, string | number] => entry[1] !== null));
}

async function loadSnapshot(tx: Tx, reportId: number) {
  return snapshot(present(await tx.dailyReport.findUniqueOrThrow({ where: { id: reportId }, include: withDetail })), await listFields(tx));
}

async function audit(tx: Tx, actor: AccessScope, action: string, reportId: number, siteId: number, before?: Snapshot, after?: Snapshot, reason?: string) {
  const { reportDate } = await tx.dailyReport.findUniqueOrThrow({ where: { id: reportId }, select: { reportDate: true } });
  await record(tx, {
    actor, action, subjectType: "daily_report", subjectId: String(reportId), subjectName: reportDate.toISOString().slice(0, 10), siteId,
    before, after: after ? { ...after, ...(reason ? { Reason: reason } : {}) } : reason ? { Reason: reason } : undefined,
  });
}

/** What the actor needs to change a report in its present state. */
function requireChange(actor: AccessScope, status: ReportStatus, reason: string) {
  if (status === "draft") {
    if (!actor.permissions.has("report.create")) requirePermission(actor, "report.edit");
    return;
  }
  requirePermission(actor, "report.edit");
  if (status === "verified") requirePermission(actor, "report.edit_verified");
  if (!reason) throw new Refused("Say why you are changing a submitted report.");
}

/** The existing row alone may retain a machine which has since moved; new selections must be at this site. */
export async function validateSelections(tx: Tx, siteId: number, date: string, lines: ReturnType<typeof reportInput.parse>["lines"], existing: readonly (VehicleIdentity & { id: number; vehicleTypeId: number | null })[]) {
  const machines = await assignedMachines(tx, siteId, date);
  for (const line of lines) {
    if (line.assetId === null) continue;
    const old = existing.find(l => l.id === line.id && l.assetId === line.assetId);
    const machine = machines.find(m => m.id === line.assetId);
    if (!machine && !old) throw new Refused("A chosen machine is not at this site. Reload the page.");
    if (line.crusherRole && (line.crusherRole !== "fuel" || (!old && !/crusher/i.test(machine!.type)))) throw new Refused("Choose a registered crusher for the shared HSD row.");
    line.registration = old ? old.registration : machine!.registration;
    line.vehicleTypeId = old ? old.vehicleTypeId : machine!.typeId;
  }
  validateVehicleRows(lines, existing);
}

export interface SaveOptions {
  /** An approved change request: checked by the approver's right to verify, not their right to enter. */
  approving?: (tx: Tx, reportId: number) => Promise<void>;
  /** Save and submit in one transaction: an incomplete report never changes the saved draft. */
  submit?: { place: Place | null };
}

export async function saveReport(db: PrismaClient, actor: AccessScope, siteId: number, date: string, raw: ReportInput, options: SaveOptions = {}) {
  requireSite(actor, siteId);
  requireDate(date);
  await requireUnlocked(db, actor, date);
  await requireOpen(db, actor);
  const input = reportInput.parse(raw);
  const place = options.submit ? requirePlace(actor, options.submit.place) : null;
  if (options.submit) requirePermission(actor, "report.create");

  return db.$transaction(async (tx) => {
    await lockSite(tx, siteId);
    const site = await tx.site.findUniqueOrThrow({ where: { id: siteId } });
    if (!site.active) throw new Refused("This site is closed.");

    const stored = await tx.dailyReport.findUnique({ where: { siteId_reportDate: { siteId, reportDate: asDate(date) } }, include: withDetail });
    const live = stored && !stored.deletedAt ? stored : null;

    if ((live?.version ?? null) !== input.version) {
      throw new Refused("Someone else saved this report after you opened it. Reload the page and enter your change again.");
    }
    if (options.submit && live && live.status !== "draft") throw new Refused("This report has already been submitted.");
    if (options.approving) {
      requirePermission(actor, "report.verify");
      if (live?.status === "verified") requirePermission(actor, "report.edit_verified");
    } else if (live) {
      if (live.status !== "draft" && isSupervisor(actor)) throw new Refused("This report is submitted. Send a change request instead.");
      requireChange(actor, live.status, input.reason);
    } else requirePermission(actor, "report.create");

    // Already-pending requests from before the new fields remain approvable.
    if (!options.approving) requireVehicleEntries(input.lines, live?.lines ?? []);

    const openingDate = site.openingDate?.toISOString().slice(0, 10);
    if (openingDate && date < openingDate) throw new Refused(`This site's stock starts on ${openingDate}. Earlier reports cannot be added.`);
    // The first report gives the site's opening. On later days a typed opening replaces the calculated one.
    const firstDay = !openingDate || date === openingDate;
    if (firstDay) {
      // The one figure that cannot be worked out or guessed.
      const openingLitres = input.openingLitres ?? num(site.openingLitres);
      if (openingLitres === null) throw new Refused("Enter the diesel in the tank at the start of this site's first day.");
      await tx.site.update({ where: { id: siteId }, data: { openingLitres, openingDate: asDate(date) } });
    }

    const types = await tx.listItem.findMany({ select: { id: true } });
    const knownIds = new Set(live?.lines.map((l) => l.id) ?? []);
    for (const line of input.lines) {
      if (line.id !== null && !knownIds.has(line.id)) throw new Refused("A line does not belong to this report. Reload the page.");
      if (line.vehicleTypeId !== null && !types.some((t) => t.id === line.vehicleTypeId)) throw new Refused("Unknown vehicle type.");
    }

    // Canonicalize the selected machines and enforce site/day uniqueness.
    await validateSelections(tx, siteId, date, input.lines, live?.lines ?? []);
    if (options.submit || options.approving || (live && live.status !== "draft")) {
      await requireDprCoverage(tx, siteId, date, input.lines);
    }

    const definitions = await listFields(tx);
    const custom = customFor(definitions, "report", input.custom, live?.custom);
    const lineCustom = input.lines.map((line, i) =>
      customFor(definitions, "line", line.custom, live?.lines.find((l) => l.id === line.id)?.custom, `Line ${i + 1}: `),
    );

    const fields = {
      custom,
      received: input.received,
      openingTyped: firstDay ? null : input.openingLitres,
      usedTyped: input.usedLitres,
      balanceTyped: input.balanceLitres,
      pricePerLitre: input.pricePerLitre,
      tripsDay: input.tripsDay,
      tripsNight: input.tripsNight,
      tonnageDay: input.tonnageDay,
      tonnageNight: input.tonnageNight,
      remarks: input.remarks,
    };
    const before = live ? snapshot(present(live), definitions) : undefined;
    // A placeholder that satisfies the database check; recalculate() writes the real figures before the transaction ends.
    const pending = { opening: 0, used: 0, adjustment: 0, closing: input.received };
    const revived = { status: "draft" as const, submittedBy: null, submittedAt: null, verifiedBy: null, verifiedAt: null, deletedAt: null, deletedBy: null, deleteReason: null, ...placeColumns(null) };
    const report = stored
      ? await tx.dailyReport.update({
          where: { id: stored.id },
          data: {
            ...fields,
            ...pending,
            version: { increment: 1 },
            ...(stored.deletedAt ? revived : {}),
            ...(live?.status === "verified" ? { status: "submitted", verifiedBy: null, verifiedAt: null } : {}),
          },
        })
      : await tx.dailyReport.create({ data: { ...fields, ...pending, siteId, reportDate: asDate(date), createdBy: actor.userId } });

    // Lines keep their ids. One that is gone from the form is marked removed, never deleted.
    const kept = new Set(input.lines.map((l) => l.id));
    await tx.issueLine.updateMany({
      where: { reportId: report.id, deletedAt: null, id: { notIn: [...kept].filter((id): id is number => id !== null) } },
      data: { deletedAt: new Date() },
    });
    for (const [position, { id, ...line }] of input.lines.entries()) {
      const { run, typed } = meterRun(line);
      const data = {
        ...line,
        purpose: line.vehicleTypeId === null && line.assetId === null ? line.purpose : null,
        custom: lineCustom[position],
        meterKey: meterKeyForLine(line),
        run,
        runTyped: typed,
        position,
      };
      if (id === null) await tx.issueLine.create({ data: { ...data, reportId: report.id } });
      else await tx.issueLine.update({ where: { id }, data });
    }

    await recalculate(tx, siteId);
    await options.approving?.(tx, report.id);
    await audit(tx, actor, live ? "report.changed" : "report.created", report.id, siteId, before, await loadSnapshot(tx, report.id), input.reason);
    if (options.submit) await markSubmitted(tx, actor, siteId, report.id, place);
    return { id: report.id, version: report.version + (options.submit ? 1 : 0) };
  });
}

/** Runs a change to one existing report while its site is locked. */
async function withReport<T>(db: PrismaClient, actor: AccessScope, siteId: number, date: string, work: (tx: Tx, report: StoredReport) => Promise<T>) {
  requireSite(actor, siteId);
  requireDate(date);
  return db.$transaction(async (tx) => {
    await lockSite(tx, siteId);
    const report = await tx.dailyReport.findFirst({ where: { siteId, reportDate: asDate(date), deletedAt: null }, include: withDetail });
    if (!report) throw new Refused("Save the report first.");
    return work(tx, report);
  });
}

/** `version` is what the person was looking at, so nobody submits or verifies figures they have not seen. */
function requireSameVersion(report: StoredReport, version: number) {
  if (report.version !== version) throw new Refused("This report changed after you opened it. Reload and check it again.");
}

async function markSubmitted(tx: Tx, actor: AccessScope, siteId: number, id: number, place: Place | null) {
  await tx.dailyReport.update({
    where: { id },
    data: { status: "submitted", submittedBy: actor.userName, submittedAt: new Date(), ...placeColumns(place), version: { increment: 1 } },
  });
  await audit(tx, actor, "report.submitted", id, siteId, undefined,
    place ? { Location: `${place.lat}, ${place.lng} (within ${place.accuracy} m)` } : undefined);
}

export async function submitReport(db: PrismaClient, actor: AccessScope, siteId: number, date: string, version: number, where: Place | null = null) {
  requirePermission(actor, "report.create");
  await requireOpen(db, actor);
  const place = requirePlace(actor, where);
  await withReport(db, actor, siteId, date, async (tx, report) => {
    requireSameVersion(report, version);
    if (report.status !== "draft") throw new Refused("This report has already been submitted.");
    requireVehicleEntries(report.lines, report.lines);
    if (hasDuplicateVehicles(report.lines, report.lines)) throw new Refused(duplicateVehicleMessage);
    await requireDprCoverage(tx, siteId, date, report.lines);
    await markSubmitted(tx, actor, siteId, report.id, place);
  });
}

export async function verifyReport(db: PrismaClient, actor: AccessScope, siteId: number, date: string, version: number) {
  requirePermission(actor, "report.verify");
  await withReport(db, actor, siteId, date, async (tx, report) => {
    requireSameVersion(report, version);
    if (report.status !== "submitted") throw new Refused("Only a submitted report can be verified.");
    await tx.dailyReport.update({
      where: { id: report.id },
      data: { status: "verified", verifiedBy: actor.userName, verifiedAt: new Date(), version: { increment: 1 } },
    });
    await audit(tx, actor, "report.verified", report.id, siteId);
  });
}

export async function adjustStock(db: PrismaClient, actor: AccessScope, siteId: number, date: string, input: { litres: number; reason: string }) {
  requirePermission(actor, "stock.adjust");
  requireDate(date);
  await requireUnlocked(db, actor, date);
  const litres = Math.round(input.litres * 1000) / 1000;
  const reason = input.reason.trim().slice(0, 300);
  if (!Number.isFinite(litres) || litres === 0 || Math.abs(litres) > 1_000_000_000) throw new Refused("Enter the litres to add, or a minus figure to take away.");
  if (reason.length < 3) throw new Refused("Give the reason for the adjustment.");

  await withReport(db, actor, siteId, date, async (tx, report) => {
    // An adjustment changes a verified report like any other correction: the office checks it again.
    const verified = report.status === "verified";
    if (verified) requirePermission(actor, "report.edit_verified");
    if (report.balanceTyped !== null) throw new Refused("This day's balance was typed. Correct the balance on the report instead.");
    const before = snapshot(present(report), await listFields(tx));
    await tx.stockAdjustment.create({ data: { reportId: report.id, litres, reason, createdBy: actor.userId } });
    await tx.dailyReport.update({
      where: { id: report.id },
      data: { version: { increment: 1 }, ...(verified ? { status: "submitted", verifiedBy: null, verifiedAt: null } : {}) },
    });
    await recalculate(tx, siteId);
    await audit(tx, actor, "stock.adjusted", report.id, siteId, before, await loadSnapshot(tx, report.id), reason);
  });
}

export async function removeReport(db: PrismaClient, actor: AccessScope, siteId: number, date: string, reasonInput: string) {
  requirePermission(actor, "report.delete");
  requireDate(date);
  await requireUnlocked(db, actor, date);
  const reason = reasonInput.trim().slice(0, 300);
  if (reason.length < 3) throw new Refused("Give the reason for removing this report.");

  await withReport(db, actor, siteId, date, async (tx, report) => {
    if (report.status === "verified") requirePermission(actor, "report.edit_verified");
    const site = await tx.site.findUniqueOrThrow({ where: { id: siteId } });
    const later = await tx.dailyReport.count({ where: { siteId, deletedAt: null, reportDate: { gt: report.reportDate } } });
    const isFirst = site.openingDate?.getTime() === report.reportDate.getTime();
    if (isFirst && later > 0) throw new Refused("This is the site's first report and later ones are built on it. Correct it instead.");
    if (report.adjustments.length > 0) throw new Refused("This report has a stock adjustment. Correct the report instead.");

    const before = snapshot(present(report), await listFields(tx));
    await tx.issueLine.updateMany({ where: { reportId: report.id, deletedAt: null }, data: { deletedAt: new Date() } });
    await tx.dailyReport.update({
      where: { id: report.id },
      data: { deletedAt: new Date(), deletedBy: actor.userId, deleteReason: reason, version: { increment: 1 } },
    });
    if (isFirst) await tx.site.update({ where: { id: siteId }, data: { openingLitres: null, openingDate: null } });
    await recalculate(tx, siteId);
    await audit(tx, actor, "report.removed", report.id, siteId, before, undefined, reason);
  });
}

export async function reportHistory(db: PrismaClient, actor: AccessScope, siteId: number, reportId: number) {
  requirePermission(actor, "report.view");
  requireSite(actor, siteId);
  return db.auditLog.findMany({
    where: { subjectType: "daily_report", subjectId: String(reportId), siteId },
    orderBy: { id: "desc" },
    take: 100,
  });
}

/** Whether to offer the form at all. saveReport() checks again. */
export function mayChange(actor: AccessScope, locked: boolean, status: ReportStatus | null): boolean {
  if (locked) return false;
  if (status === null) return actor.permissions.has("report.create");
  if (status === "draft") return actor.permissions.has("report.create") || actor.permissions.has("report.edit");
  return actor.permissions.has("report.edit") && (status !== "verified" || actor.permissions.has("report.edit_verified"));
}
