// The stock and report suite, against a real MySQL. Run with `docker compose run --rm test`.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { SEEDED_ROLES, ALL_PERMISSIONS, type Permission } from "@/features/identity/domain/permissions";
import { addDays, today } from "../domain/report";
import type { ReportInput } from "./input";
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

  const line = (litres: number, over: Partial<ReportInput["lines"][number]> = {}): ReportInput["lines"][number] => ({
    id: null, vehicleTypeId: vehicle, purpose: null, registration: "", litres, startMeter: null, closeMeter: null, run: null,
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
    for (const table of ["auditLog", "stockAdjustment", "issueLine", "dailyReport", "listItem", "session", "account", "twoFactor", "verification", "userSite", "user", "rolePermission", "role", "site"] as const) {
      await (owner[table] as { deleteMany(): Promise<unknown> }).deleteMany();
    }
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
    await resave(0, { openingLitres: 9999 });
    expect((await read(0)).opening).toBe(620);
    await expect(saveReport(db, admin(), site, day(3), report({ openingLitres: 1 }))).rejects.toThrow("stock starts on");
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

    await expect(submitReport(db, manager(), site, today(), 99)).rejects.toThrow("changed after you opened");
    await submitReport(db, manager(), site, today(), await version());
    await expect(resave(0, { reason: "" }, manager())).rejects.toThrow("Say why");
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
});
