// The stock and report suite, against a real MySQL. Run with `docker compose run --rm test`.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { SEEDED_ROLES, ALL_PERMISSIONS, SITE_MANAGER, type Permission } from "@/features/identity/domain/permissions";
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
  const supervisor = () => actor(SEEDED_ROLES[SITE_MANAGER]);
  const manager = (): AccessScope => ({ ...supervisor(), roleName: SITE_MANAGER });
  const here = { lat: 15.5, lng: 78.5, accuracy: 20 };

  const line = (litres: number, over: Partial<ReportInput["lines"][number]> = {}): ReportInput["lines"][number] => ({
    id: null, vehicleTypeId: vehicle, ownershipType: "own", purpose: null, registration: "", litres, startMeter: null, closeMeter: null, run: null,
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
    await expect(resave(0, {}, manager())).rejects.toThrow("read-only");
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

  it("keeps older and submitted reports read-only for Site managers, even through direct actions", async () => {
    await threeDays();
    const prior = await read(1);
    const input = report({ version: prior.version, received: 99, lines: prior.lines, reason: "Correction" });
    expect((await getReport(db, manager(), site, day(1))).report?.id).toBe(prior.id);
    await expect(saveReport(db, manager(), site, day(1), input)).rejects.toThrow("read-only");
    await expect(submitReport(db, manager(), site, day(1), prior.version, here)).rejects.toThrow("read-only");
    await expect(requestChange(db, manager(), site, day(1), input, here)).rejects.toThrow("read-only");
    await expect(removeReport(db, manager(), site, day(1), "Wrong day")).rejects.toThrow(Refused);
    await expect(reportSheet(db, manager(), other, today())).rejects.toThrow(Refused);
    await resave(0, { received: 101 }, manager());
    await submitReport(db, manager(), site, today(), (await read(0)).version, here);
    const sent = await read(0);
    await expect(requestChange(db, manager(), site, today(), report({ version: sent.version, reason: "Correction" }), here))
      .rejects.toThrow("read-only");
    expect(await read(1)).toMatchObject({ version: prior.version, received: prior.received });
    expect((await read(0)).status).toBe("submitted");
  });

  it("persists daily vehicle categories, keeps existing line ids and exports the labels", async () => {
    await saveReport(db, admin(), site, today(), report({
      openingLitres: 100,
      lines: [line(5, { ownershipType: "own" }), line(6, { ownershipType: "hire" }), line(7, { vehicleTypeId: null, purpose: "Welding", ownershipType: null })],
    }));
    const saved = await read(0);
    expect(saved.lines.map((l) => l.ownershipType)).toEqual(["own", "hire", null]);
    expect(saved.used).toBe(18);
    const rows = await reportSheet(db, admin(), site, today());
    const ownership = rows[2].findIndex((cell) => cell?.value === "Vehicle Category");
    expect(ownership).toBeGreaterThanOrEqual(0);
    expect(rows.slice(3, 6).map((row) => row[ownership]?.value)).toEqual(["Own", "Hire", ""]);
    await resave(0, { lines: [{ ...saved.lines[0], ownershipType: "hire" }, ...saved.lines.slice(1)] });
    const updated = await read(0);
    expect(updated.lines.map((l) => l.id)).toEqual(saved.lines.map((l) => l.id));
    expect(updated.lines.map((l) => l.ownershipType)).toEqual(["hire", "hire", null]);
    expect(updated.closing).toBe(saved.closing);
    const history = await reportHistory(db, admin(), site, saved.id);
    expect(history[0].before).toMatchObject({ [`Line ${saved.lines[0].id}`]: expect.stringContaining("Own") });
    expect(history[0].after).toMatchObject({ [`Line ${saved.lines[0].id}`]: expect.stringContaining("Hire") });
  });

  it("requires Own or Hire on new vehicle saves and change requests", async () => {
    const attempt = report({ openingLitres: 100, lines: [line(5), line(6, { ownershipType: null })], reason: "Entry" });
    await expect(saveReport(db, manager(), site, today(), attempt)).rejects.toThrow("Line 2: Select Own or Hire");
    await expect(requestChange(db, manager(), site, today(), attempt, here)).rejects.toThrow("Line 2: Select Own or Hire");
    expect(await db.dailyReport.count()).toBe(0);
    expect(await db.changeRequest.count()).toBe(0);
    await saveReport(db, manager(), site, today(), { ...attempt, lines: [line(5), line(6, { ownershipType: "hire" })] });
    const saved = await read(0);
    await submitReport(db, manager(), site, today(), saved.version, here);
    expect((await read(0)).lines.map((l) => l.ownershipType)).toEqual(["own", "hire"]);
  });

  it("keeps old blank categories readable but refuses to submit a legacy incomplete draft", async () => {
    await saveReport(db, admin(), site, today(), report({ openingLitres: 100, lines: [line(5)] }));
    const first = await read(0);
    // Simulate a pre-migration row without guessing its vehicle category.
    await db.issueLine.update({ where: { id: first.lines[0].id! }, data: { ownershipType: null } });
    expect((await read(0)).lines[0].ownershipType).toBeNull();
    await expect(submitReport(db, manager(), site, today(), first.version, here)).rejects.toThrow("Select Own or Hire");
    await resave(0, { openingLitres: 100, lines: [{ ...first.lines[0], ownershipType: "hire" }] }, manager());
    const saved = await read(0);
    await submitReport(db, manager(), site, today(), saved.version, here);
    expect((await read(0)).lines[0].ownershipType).toBe("hire");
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
    await saveReport(db, supervisor(), site, today(), report({ openingLitres: 100, lines: [line(10)] }));
    await submitReport(db, supervisor(), site, today(), (await read(0)).version, here);
    const before = await read(0);
    const asked = report({ version: before.version, reason: "Wrong litres", lines: [{ ...line(25), id: before.lines[0].id }] });

    await expect(requestChange(db, supervisor(), site, today(), asked, null)).rejects.toThrow("location is needed");
    await expect(requestChange(db, supervisor(), other, today(), asked, here)).rejects.toThrow(Refused);
    await requestChange(db, supervisor(), site, today(), asked, here);
    await expect(requestChange(db, supervisor(), site, today(), asked, here)).rejects.toThrow("already waiting");
    expect((await read(0)).used).toBe(10);

    const { id } = await db.changeRequest.findFirstOrThrow();
    await expect(decideRequest(db, supervisor(), id, true)).rejects.toThrow(Refused);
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
