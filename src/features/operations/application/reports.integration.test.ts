// The stock and report suite, against a real MySQL. Run with `docker compose run --rm test`.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { SEEDED_ROLES, ALL_PERMISSIONS, type Permission } from "@/features/identity/domain/permissions";
import { timeNow } from "../domain/entry";
import { addDays, today } from "../domain/report";
import type { ReportInput } from "./input";
import { reportSheet } from "./export";
import { decideRequest, requestChange, requestsFor } from "./requests";
import { saveSettings } from "@/features/settings/application/settings";
import { ledger, sitesForDay, waitingForCheck } from "./overview";
import { adjustStock, getReport, removeReport, reportHistory, saveReport, submitReport, verifyReport } from "./reports";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("daily reports", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  const day = (ago: number) => addDays(today(), -ago);
  let site = 0;
  let other = 0;
  let vehicle = 0;

  const actor = (permissions: readonly Permission[], sites: AccessScope["sites"] = [site]): AccessScope => ({
    userId: "u", userName: "Person", permissions: new Set(permissions), sites,
  });
  const admin = () => actor(ALL_PERMISSIONS, "all");
  const manager = () => actor(SEEDED_ROLES["Site manager"]);
  const here = { lat: 15.5, lng: 78.5, accuracy: 20 };

  let serial = 0;
  const line = (litres: number, over: Partial<ReportInput["lines"][number]> = {}): ReportInput["lines"][number] => ({
    id: null, vehicleTypeId: vehicle, vehicleCategory: "own", purpose: null, registration: `TEST-${++serial}`, litres, startMeter: null, closeMeter: null, run: null,
    meterUnit: "hours", holes: null, holeDepthFt: null, trips: null, tonnage: null, breakdown: false, remarks: "", ...over,
  });
  const report = (over: Partial<ReportInput> = {}): ReportInput => ({
    version: null, openingLitres: null, received: 0, pricePerLitre: null, tripsDay: null, tripsNight: null,
    tonnageDay: null, tonnageNight: null, remarks: "", reason: "", lines: [], ...over,
  });
  const chain = async () => (await ledger(db, admin(), site, day(10), today())).rows.map((r) => [r.opening, r.closing]);
  /** Three days: 500 in the tank, then 100 received and 40 used each day. */
  const threeDays = async () => {
    for (const [index, ago] of [2, 1, 0].entries()) {
      await saveReport(db, admin(), site, day(ago), report({ openingLitres: index === 0 ? 500 : null, received: 100, lines: [line(40)] }));
    }
  };
  const read = async (ago: number) => (await getReport(db, admin(), site, day(ago))).report!;
  const resave = (ago: number, over: Partial<ReportInput>, as: AccessScope = admin()) =>
    read(ago).then((r) => saveReport(db, as, site, day(ago), report({ version: r.version, received: r.received, lines: r.lines, reason: "Correction", ...over })));

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    site = (await db.site.create({ data: { name: "Site A", code: "A1" } })).id;
    other = (await db.site.create({ data: { name: "Site B", code: "B1" } })).id;
    vehicle = (await db.listItem.create({ data: { listKey: "vehicle_type", label: "Excavator" } })).id;
  });

  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("suggests only an earlier recorded price from the same site, without replacing a saved price", async () => {
    expect((await getReport(db, admin(), site, day(4))).previousPrice).toBeNull();
    await saveReport(db, admin(), site, day(4), report({ openingLitres: 100, pricePerLitre: 94.5 }));
    await saveReport(db, admin(), site, day(3), report({ pricePerLitre: 99 }));
    await removeReport(db, admin(), site, day(3), "Wrong price");
    await saveReport(db, admin(), site, day(2), report({ pricePerLitre: null }));
    await saveReport(db, admin(), other, day(2), report({ openingLitres: 100, pricePerLitre: 96.2 }));
    // A later report must not affect the suggestion for a missing earlier day.
    await saveReport(db, admin(), site, today(), report({ pricePerLitre: 98 }));
    const a = await getReport(db, admin(), site, day(1));
    const b = await getReport(db, admin(), other, day(1));
    expect(a.previousPrice).toEqual({ pricePerLitre: 94.5, date: day(4) });
    expect(b.previousPrice).toEqual({ pricePerLitre: 96.2, date: day(2) });
    expect((await getReport(db, admin(), site, day(2))).previousPrice).toBeNull();
    expect((await read(2)).pricePerLitre).toBeNull();
    expect((await read(0)).pricePerLitre).toBe(98);
    // A different price or an intentionally blank field is still saved as entered.
    await saveReport(db, admin(), site, day(1), report({ pricePerLitre: 95.8 }));
    expect((await read(1)).pricePerLitre).toBe(95.8);
    await resave(1, { pricePerLitre: null });
    expect((await read(1)).pricePerLitre).toBeNull();
    expect((await read(4)).pricePerLitre).toBe(94.5);
  });

  it("filters the site register, rejects duplicate registrations on save, and allows them tomorrow", async () => {
    const asset = (registration: string, siteId: number) => db.asset.create({ data: {
      registration, siteId, typeId: vehicle, make: "Maker", model: "Tipper", chassis: "", engine: "", owner: "", statusReason: "", remarks: "",
    } });
    const a = await asset("AP 01 AB 1234", site);
    const b = await asset("AP01XY9999", other);
    const listed = await getReport(db, admin(), site, day(1));
    expect(listed.machines.map(m => m.id)).toEqual([a.id]);
    expect(listed.machines[0].label).toContain("AP 01 AB 1234");
    const registered = line(10, { assetId: a.id, registration: "spoof" });
    const manual = line(5, { vehicleTypeId: null, manualVehicleName: "Tipper", registration: "ap-01-ab-1234" });
    const message = "This vehicle has already been entered for the selected site and date.";
    await expect(saveReport(db, admin(), site, day(1), report({ openingLitres: 1000, lines: [line(1, { assetId: b.id })] }))).rejects.toThrow("not at this site");
    await expect(saveReport(db, admin(), site, day(1), report({ openingLitres: 1000, lines: [registered, manual] }))).rejects.toThrow(message);
    await saveReport(db, admin(), site, day(1), report({ openingLitres: 1000, lines: [registered] }));
    const saved = await read(1);
    expect(saved.lines[0].registration).toBe("AP 01 AB 1234");
    await expect(resave(1, { lines: [...saved.lines, manual] })).rejects.toThrow(message);
    await resave(1, { lines: [manual] });
    expect((await read(1)).lines[0].vehicle).toBe("Tipper");
    await saveReport(db, admin(), site, today(), report({ lines: [registered] }));
    expect((await read(0)).lines[0].assetId).toBe(a.id);
  });

  it("requires all assigned vehicles, atomically rejects incomplete submission, and keeps dated assignments", async () => {
    const machine = async (registration: string, siteId: number) => (await db.asset.create({ data: {
      registration, siteId, typeId: vehicle, make: "Maker", model: "", chassis: "", engine: "", owner: "", statusReason: "", remarks: "",
    } })).id;
    const a = await machine("DPR-1", site);
    const b = await machine("DPR-2", other);
    const on = (date: string) => new Date(date + "T00:00:00Z");
    await db.assetAssignment.createMany({ data: [
      { assetId: a, siteId: site, fromDate: on(day(3)), movedBy: "Admin" },
      { assetId: b, siteId: site, fromDate: on(day(3)), toDate: on(today()), movedBy: "Admin" },
      { assetId: b, siteId: other, fromDate: on(today()), movedBy: "Admin" },
    ] });
    expect((await getReport(db, admin(), site, day(1))).machines.map(m => m.id)).toEqual([a, b]);
    expect((await getReport(db, admin(), site, today())).machines.map(m => m.id)).toEqual([a]);
    const worked = line(10, { assetId: a, startMeter: 10, closeMeter: 12 });
    const idle = line(0, { assetId: b, remarks: "No Work" });
    const draft = await saveReport(db, admin(), site, day(1), report({ openingLitres: 100, lines: [worked] }));
    await expect(submitReport(db, admin(), site, day(1), draft.version)).rejects.toThrow("Complete all assigned vehicles");
    await expect(saveReport(db, admin(), site, day(1), report({ version: draft.version, lines: [worked, { ...idle, trips: 2 }] }), { submit: { place: null } })).rejects.toThrow("No Work");
    expect((await read(1)).version).toBe(draft.version);
    expect((await read(1)).status).toBe("draft");
    expect((await read(1)).lines).toHaveLength(1);
    const saved = await read(1);
    await saveReport(db, admin(), site, day(1), report({ version: saved.version, lines: [...saved.lines, idle] }), { submit: { place: null } });
    expect((await read(1)).status).toBe("submitted");
    expect((await read(1)).lines[1]).toMatchObject({ assetId: b, remarks: "No Work" });
    expect((await getReport(db, admin(), other, today())).machines.map(m => m.id)).toEqual([b]);
  });

  it("stores shared crusher HSD once and keeps independent meter readings without registration", async () => {
    const group = [
      line(600, { vehicleTypeId: null, crusherGroup: "Mobile Crusher (Raja Ghosh)", crusherRole: "fuel", registration: "", shift: "night" }),
      ...([["jaw", 6394.2, 6402.6], ["cone", 7410.3, 7419], ["screen", 729.37, 738.9]] as const).map(([crusherRole, startMeter, closeMeter]) =>
        line(0, { vehicleTypeId: null, crusherGroup: "Mobile Crusher (Raja Ghosh)", crusherRole, registration: "", shift: "night", startMeter, closeMeter })),
    ];
    await saveReport(db, admin(), site, day(1), report({ openingLitres: 1000, lines: group }));
    const saved = await read(1);
    expect(saved.used).toBe(600);
    expect(saved.lines.map(l => l.worked)).toEqual([null, 8.4, 8.7, 9.53]);
    expect(saved.lines.every(l => l.registration === "")).toBe(true);
    const next = await getReport(db, admin(), site, today());
    expect(next.lastClose["crusher:mobile crusher (raja ghosh):jaw"]).toBe(6402.6);
    const sheet = await reportSheet(db, admin(), site, day(1));
    expect(sheet[3][3]).toMatchObject({ value: 600 });
    expect(sheet[4][3]).toBeNull();
    await expect(resave(1, { lines: saved.lines.map(l => l.crusherRole === "jaw" ? { ...l, litres: 600 } : l) })).rejects.toThrow("Enter HSD once");
    expect((await read(1)).used).toBe(600);
  });

  it("asks for an opening once, then carries the closing forward", async () => {
    await expect(saveReport(db, admin(), site, day(1), report())).rejects.toThrow("start of this site's first day");
    await threeDays();
    expect(await chain()).toEqual([[500, 560], [560, 620], [620, 680]]);
    // A later day's opening can be typed over the calculated one, and emptied again.
    await resave(0, { openingLitres: 9999 });
    expect((await read(0)).opening).toBe(9999);
    await resave(0, { openingLitres: null });
    expect((await read(0)).opening).toBe(620);
    await expect(saveReport(db, admin(), site, day(3), report({ openingLitres: 1 }))).rejects.toThrow("stock starts on");
  });

  it("keeps a typed balance, carries it forward and refuses to adjust that day", async () => {
    await threeDays();
    await resave(2, { balanceLitres: 1000 });
    expect(await chain()).toEqual([[500, 1000], [1000, 1060], [1060, 1120]]);
    expect((await read(2)).balanceTyped).toBe(1000);
    await resave(2, { balanceLitres: null });
    expect(await chain()).toEqual([[500, 560], [560, 620], [620, 680]]);
  });

  it("carries a back-dated correction forward and keeps line ids", async () => {
    await threeDays();
    const before = await read(2);
    await resave(2, { received: 0, lines: [{ ...before.lines[0], litres: 50.125 }] });
    expect(await chain()).toEqual([[500, 449.875], [449.875, 509.875], [509.875, 569.875]]);
    expect((await read(2)).lines[0].id).toBe(before.lines[0].id);
  });

  it("changes nothing when any later day would go below zero", async () => {
    await saveReport(db, admin(), site, day(1), report({ openingLitres: 100, lines: [line(10)] }));
    await saveReport(db, admin(), site, day(0), report({ lines: [line(80)] }));
    await expect(resave(1, { lines: [line(30)] })).rejects.toThrow("below zero");
    expect(await chain()).toEqual([[100, 90], [90, 10]]);
  });

  it("keeps two saves made at the same moment consistent", async () => {
    await saveReport(db, admin(), site, day(2), report({ openingLitres: 1000 }));
    await Promise.all([1, 0].map((ago) => saveReport(db, admin(), site, day(ago), report({ lines: [line(100)] }))));
    const rows = await chain();
    expect(rows[2][0]).toBe(rows[1][1]);
    expect(rows[2][1]).toBe(800);
  });

  it("marks removed lines and reports instead of deleting them", async () => {
    await saveReport(db, admin(), site, day(1), report({ openingLitres: 500, lines: [line(40)] }));
    await saveReport(db, admin(), site, day(0), report({ lines: [line(10), line(20)] }));
    const stored = await read(0);
    await resave(0, { lines: [stored.lines[1]] });
    expect(await db.issueLine.count({ where: { deletedAt: { not: null } } })).toBe(1);
    await removeReport(db, admin(), site, day(0), "Wrong date");
    expect(await chain()).toEqual([[500, 460]]);
    await saveReport(db, admin(), site, day(0), report({ lines: [line(5)] }));
    expect(await chain()).toEqual([[500, 460], [460, 455]]);
  });

  it("adjusts stock with a reason and carries it forward", async () => {
    await threeDays();
    await adjustStock(db, admin(), site, day(1), { litres: -12.5, reason: "Tank dip" });
    expect(await chain()).toEqual([[500, 560], [560, 607.5], [607.5, 667.5]]);
    await expect(adjustStock(db, admin(), site, day(1), { litres: 5, reason: "" })).rejects.toThrow(Refused);
    await expect(adjustStock(db, manager(), site, day(0), { litres: 5, reason: "Dip" })).rejects.toThrow(Refused);
  });

  it("sends a verified report back to the office when its stock is adjusted", async () => {
    await saveReport(db, admin(), site, today(), report({ openingLitres: 100 }));
    await submitReport(db, admin(), site, today(), (await read(0)).version);
    await verifyReport(db, admin(), site, today(), (await read(0)).version);
    const adjuster = actor(["report.view", "stock.adjust", "report.delete"]);
    await expect(adjustStock(db, adjuster, site, today(), { litres: 1, reason: "Dip" })).rejects.toThrow(Refused);
    await expect(removeReport(db, adjuster, site, today(), "Wrong day")).rejects.toThrow(Refused);
    await adjustStock(db, admin(), site, today(), { litres: 1, reason: "Dip" });
    expect((await read(0)).status).toBe("submitted");
  });

  it("refuses another site, a future date, a locked date and a missing permission", async () => {
    const attempts = [
      () => getReport(db, manager(), other, today()),
      () => saveReport(db, manager(), other, today(), report({ openingLitres: 1 })),
      () => ledger(db, manager(), other),
      () => saveReport(db, manager(), site, addDays(today(), 1), report({ openingLitres: 1 })),
      () => saveReport(db, manager(), site, day(4), report({ openingLitres: 1 })),
      () => saveReport(db, actor(SEEDED_ROLES.Viewer), site, today(), report({ openingLitres: 1 })),
      () => adjustStock(db, admin(), site, today(), { litres: 1, reason: "No report yet" }),
      () => waitingForCheck(db, manager()),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toThrow(Refused);
    expect((await sitesForDay(db, manager(), today())).map((s) => s.id)).toEqual([site]);
  });

  it("goes draft, submitted, verified, and back when corrected", async () => {
    await saveReport(db, manager(), site, today(), report({ openingLitres: 100, lines: [line(10)] }));
    const version = async () => (await read(0)).version;

    await expect(submitReport(db, manager(), site, today(), 99, here)).rejects.toThrow("changed after you opened");
    await expect(submitReport(db, manager(), site, today(), await version())).rejects.toThrow("location is needed");
    await submitReport(db, manager(), site, today(), await version(), here);
    expect((await read(0)).place).toEqual(here);
    await expect(resave(0, {}, manager())).rejects.toThrow("Send a change request");
    await expect(verifyReport(db, manager(), site, today(), await version())).rejects.toThrow(Refused);

    const office = actor(SEEDED_ROLES["Office checker"], "all");
    expect(await waitingForCheck(db, office)).toHaveLength(1);
    await verifyReport(db, office, site, today(), await version());
    await expect(resave(0, {}, manager())).rejects.toThrow(Refused);
    await resave(0, { received: 5 });
    expect((await read(0)).status).toBe("submitted");

    const history = await reportHistory(db, admin(), site, (await read(0)).id);
    expect(history.map((h) => h.action)).toEqual(["report.changed", "report.verified", "report.submitted", "report.created"]);
    expect(history[0].before).toMatchObject({ "Diesel received": 0 });
    expect(history[0].after).toMatchObject({ "Diesel received": 5, Reason: "Correction" });
  });

  it("returns all authorized pending DPR dates, submission identity, and removes verified reports from the queue", async () => {
    const office = actor(SEEDED_ROLES["Office checker"], [site]);
    const submitter = { ...admin(), userName: "Murali" };
    for (const [siteId, date] of [[site, day(2)], [site, day(1)], [other, day(1)]] as const) {
      await saveReport(db, submitter, siteId, date, report({ openingLitres: 100, lines: [line(5)] }), { submit: { place: null } });
    }
    // A saved draft is not reviewable.
    await saveReport(db, submitter, site, today(), report({ lines: [line(5)] }));
    const pending = await waitingForCheck(db, office);
    expect(pending.map(r => [r.siteId, r.date, r.submittedBy])).toEqual([[site, day(2), "Murali"], [site, day(1), "Murali"]]);
    expect(pending.every(r => r.id > 0 && r.submittedAt !== null)).toBe(true);
    await verifyReport(db, office, site, day(2), (await read(2)).version);
    expect((await waitingForCheck(db, office)).map(r => r.date)).toEqual([day(1)]);
    expect(await waitingForCheck(db, admin())).toHaveLength(2);
  });

  it("requires a vehicle and a daily category before saving or requesting approval", async () => {
    const noCategory = report({ openingLitres: 100, lines: [line(5), line(6, { vehicleCategory: null })], reason: "Entry" });
    await expect(saveReport(db, manager(), site, today(), noCategory)).rejects.toThrow("Line 2: Select Own or Hire");
    await expect(requestChange(db, manager(), site, today(), noCategory, here)).rejects.toThrow("Line 2: Select Own or Hire");
    const noVehicle = report({ openingLitres: 100, lines: [line(5, { vehicleTypeId: null, purpose: "Welding", vehicleCategory: null })], reason: "Entry" });
    await expect(saveReport(db, manager(), site, today(), noVehicle)).rejects.toThrow("Select a vehicle");
    await expect(requestChange(db, manager(), site, today(), noVehicle, here)).rejects.toThrow("Select a vehicle");
    expect(await db.dailyReport.count()).toBe(0);
    expect(await db.changeRequest.count()).toBe(0);
  });

  it("retains and exports the selected categories, including after submission and edits", async () => {
    await saveReport(db, manager(), site, today(), report({ openingLitres: 100, lines: [line(5), line(6, { vehicleCategory: "hire" })] }));
    const saved = await read(0);
    await submitReport(db, manager(), site, today(), saved.version, here);
    const submitted = await read(0);
    expect(submitted.lines.map((l) => l.vehicleCategory)).toEqual(["own", "hire"]);
    expect(submitted.used).toBe(11);
    const rows = await reportSheet(db, manager(), site, today());
    const category = rows[2].findIndex((cell) => cell?.value === "Vehicle Category");
    expect(category).toBeGreaterThanOrEqual(0);
    expect(rows.slice(3, 5).map((row) => row[category]?.value)).toEqual(["Own", "Hire"]);
    await resave(0, { openingLitres: 100, lines: [{ ...saved.lines[0], vehicleCategory: "hire" }, saved.lines[1]] });
    const updated = await read(0);
    expect(updated.lines.map((l) => l.id)).toEqual(saved.lines.map((l) => l.id));
    expect(updated.lines.map((l) => l.vehicleCategory)).toEqual(["hire", "hire"]);
    expect(updated.closing).toBe(saved.closing);
    const history = await reportHistory(db, admin(), site, saved.id);
    expect(history[0].before).toMatchObject({ [`Line ${saved.lines[0].id}`]: expect.stringContaining("Own") });
    expect(history[0].after).toMatchObject({ [`Line ${saved.lines[0].id}`]: expect.stringContaining("Hire") });
  });

  it("preserves a legacy purpose-only row and requires category for a legacy vehicle draft", async () => {
    await saveReport(db, admin(), site, today(), report({ openingLitres: 100, lines: [line(5), line(6)] }));
    const first = await read(0);
    // Simulate rows saved before the new category/vehicle requirement.
    await db.issueLine.update({ where: { id: first.lines[0].id! }, data: { vehicleCategory: null } });
    await db.issueLine.update({ where: { id: first.lines[1].id! }, data: { vehicleTypeId: null, purpose: "Welding", vehicleCategory: null } });
    const old = await read(0);
    expect(old.lines.map((l) => l.vehicleCategory)).toEqual([null, null]);
    expect(old.lines[1].vehicle).toBe("Welding");
    await expect(submitReport(db, manager(), site, today(), old.version, here)).rejects.toThrow("Select Own or Hire");
    const corrected = [{ ...old.lines[0], vehicleCategory: "own" as const }, old.lines[1]];
    await resave(0, { openingLitres: 100, lines: corrected }, manager());
    const saved = await read(0);
    await submitReport(db, manager(), site, today(), saved.version, here);
    const sent = await read(0);
    expect(sent.lines[1]).toMatchObject({ id: old.lines[1].id, purpose: "Welding", litres: 6, vehicleCategory: null });
    expect(sent.used).toBe(11);
  });

  it("refuses to save over someone else's change", async () => {
    await saveReport(db, admin(), site, today(), report({ openingLitres: 100 }));
    await expect(saveReport(db, admin(), site, today(), report())).rejects.toThrow("Someone else saved");
  });

  it("fills and flags meter readings by registration", async () => {
    await saveReport(db, admin(), site, day(1), report({ openingLitres: 100, lines: [line(1, { registration: "TEST 01", startMeter: 5, closeMeter: 9 })] }));
    await saveReport(db, admin(), site, day(0), report({ lines: [line(1, { registration: "test-01", startMeter: 11, closeMeter: 12 })] }));
    const view = await getReport(db, admin(), site, today());
    expect(view.lastClose).toEqual({ TEST01: 9 });
    expect(view.flags).toEqual(["Line 1 (test-01): start 11 differs from the last closing 9."]);
  });

  const hours = async (entryFrom: string, entryTo: string) =>
    saveSettings(db, admin(), { companyName: "MSR", lockDays: 3, warningDays: 30, leadDays: 2, unusualPercent: 30, entryFrom, entryTo });
  const inHours = (offset: number) => timeNow(new Date(Date.now() + offset * 3_600_000));

  it("holds supervisors to the entry hours, but not the office", async () => {
    await hours(inHours(2), inHours(3));
    const attempt = report({ openingLitres: 100, lines: [line(10)] });
    await expect(saveReport(db, manager(), site, today(), attempt)).rejects.toThrow("Entry is open from");
    await saveReport(db, admin(), site, today(), attempt);
    await expect(submitReport(db, manager(), site, today(), (await read(0)).version, here)).rejects.toThrow("Entry is open from");
    await hours(inHours(-1), inHours(1));
    await submitReport(db, manager(), site, today(), (await read(0)).version, here);
  });

  it("changes a submitted report only when the office approves the request", async () => {
    const office = actor(SEEDED_ROLES["Office checker"], "all");
    await saveReport(db, manager(), site, today(), report({ openingLitres: 100, lines: [line(10)] }));
    await submitReport(db, manager(), site, today(), (await read(0)).version, here);
    const before = await read(0);
    const asked = report({ version: before.version, reason: "Wrong litres", lines: [{ ...line(25), id: before.lines[0].id }] });

    await expect(requestChange(db, manager(), site, today(), asked, null)).rejects.toThrow("location is needed");
    await expect(requestChange(db, manager(), other, today(), asked, here)).rejects.toThrow(Refused);
    await requestChange(db, manager(), site, today(), asked, here);
    await expect(requestChange(db, manager(), site, today(), asked, here)).rejects.toThrow("already waiting");
    expect((await read(0)).used).toBe(10);

    const { id } = await db.changeRequest.findFirstOrThrow();
    await expect(decideRequest(db, manager(), id, true)).rejects.toThrow(Refused);
    await decideRequest(db, office, id, true);
    expect(await read(0)).toMatchObject({ used: 25, closing: 75, status: "submitted", place: here });
    await expect(decideRequest(db, office, id, false)).rejects.toThrow("already been decided");
  });

  it("creates a missed day from an approved request, and leaves a rejected one unwritten", async () => {
    const office = actor(SEEDED_ROLES["Office checker"], "all");
    const asked = report({ openingLitres: 100, reason: "Missed the hours", lines: [line(10)] });
    await requestChange(db, manager(), site, today(), asked, here);
    expect((await requestsFor(db, office, site, today(), null))[0].changes).toContainEqual({ label: "Diesel in tank at start", from: "—", to: "100" });
    await decideRequest(db, office, (await db.changeRequest.findFirstOrThrow()).id, false, "Check the dip");
    expect(await db.dailyReport.count()).toBe(0);
    await requestChange(db, manager(), site, today(), asked, here);
    await decideRequest(db, office, (await db.changeRequest.findFirstOrThrow({ where: { status: "pending" } })).id, true);
    expect(await read(0)).toMatchObject({ status: "submitted", submittedBy: "Person", closing: 90 });
  });
});
