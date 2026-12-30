// The home overview, day-to-day reports and the vehicles table against a real MySQL.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { ALL_PERMISSIONS, type Permission, SEEDED_ROLES } from "@/features/identity/domain/permissions";
import { getReport, saveReport, submitReport } from "@/features/operations/application/reports";
import { addDays, today } from "@/features/operations/domain/report";
import { fleetSummary } from "@/features/plant/domain/fleet-summary";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { type DayReportKey, dayReports, dayReportSheet, runDayReport } from "./day-reports";
import { fleetRegister } from "./fleet-register";
import { dailyOverview, waitingWork } from "./overview";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("day-to-day reports", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  const now = today();
  let siteA = 0;
  let siteB = 0;
  let tipper = 0;
  let assets: number[] = [];

  const admin: AccessScope = { userId: "u", userName: "Admin", permissions: new Set(ALL_PERMISSIONS), sites: "all" };
  const only = (permissions: readonly Permission[], sites: number[]): AccessScope => ({ userId: "v", userName: "Viewer", permissions: new Set(permissions), sites });
  const range = () => ({ from: addDays(now, -1), to: now });
  const cells = async (key: DayReportKey, actor = admin) => (await runDayReport(db, actor, key, range())).rows.map((r) => r.cells);

  const enter = (siteId: number, date: string, line: { registration: string; assetId?: number; litres: number; breakdown?: boolean }) =>
    saveReport(db, admin, siteId, date, {
      version: null, openingLitres: 1000, received: 500, pricePerLitre: 90, tripsDay: null, tripsNight: null, tonnageDay: null, tonnageNight: null, remarks: "", reason: "",
      lines: [{
        id: null, assetId: line.assetId ?? null, vehicleTypeId: tipper, vehicleCategory: "own", purpose: null, registration: line.registration, litres: line.litres, startMeter: 10, closeMeter: 20, run: null, meterUnit: "hours",
        holes: null, holeDepthFt: null, trips: 4, tonnage: null, breakdown: line.breakdown ?? false, remarks: "", custom: {},
      }],
    });

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    const start = new Date(`${addDays(now, -1)}T00:00:00Z`);
    siteA = (await db.site.create({ data: { name: "Site A", code: "A1", createdAt: start } })).id;
    siteB = (await db.site.create({ data: { name: "Site B", code: "B1", createdAt: start } })).id;
    tipper = (await db.listItem.create({ data: { listKey: "vehicle_type", label: "Tipper" } })).id;
    const idle = (await db.listItem.create({ data: { listKey: "machine_status", label: "Idle" } })).id;
    const machine = async (registration: string, siteId: number, insuranceOn: string | null, statusId: number | null = null) =>
      (await db.asset.create({ data: { typeId: tipper, make: "", model: "", registration, chassis: "", engine: "", owner: "", siteId, statusId, statusReason: "", remarks: "", insuranceOn: insuranceOn ? new Date(`${insuranceOn}T00:00:00Z`) : null } })).id;
    assets = [await machine("TEST-1", siteA, addDays(now, -1)), await machine("TEST-2", siteA, addDays(now, 400), idle), await machine("TEST-3", siteB, null)];
    await enter(siteA, now, { registration: "TEST-1", assetId: assets[0], litres: 100, breakdown: true });
    await enter(siteB, now, { registration: "TEST 3", litres: 300 });
  });

  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("adds up the overview and counts yesterday as missing", async () => {
    const all = await dailyOverview(db, admin, range());
    expect(all.used.value).toBe(400);
    expect(all.received.value).toBe(1000);
    expect(all.left).toBe(2600);
    expect(all.sites.map((s) => s.name)).toEqual(["Site A", "Site B"]);
    expect(all.reporting.expected).toBeGreaterThanOrEqual(2);
    expect(all.reporting.missing).toBe((await cells("missing")).length);
    const mine = await dailyOverview(db, only(SEEDED_ROLES.Viewer, [siteA]), range());
    expect(mine).toMatchObject({ used: { value: 100 }, sites: [{ name: "Site A" }] });
    await expect(dailyOverview(db, only(SEEDED_ROLES.Viewer, [siteA]), { ...range(), siteId: siteB })).rejects.toThrow(Refused);
  });

  it("counts every machine by category and keeps the counts to the reader's sites", async () => {
    // Drafts are not official machine status. Complete and submit both sites.
    expect((await fleetRegister(db, admin)).find(m => m.id === assets[0])?.state).toBe("unset");
    const a = (await getReport(db, admin, siteA, now)).report!;
    const b = (await getReport(db, admin, siteB, now)).report!;
    await saveReport(db, admin, siteA, now, {
      version: a.version, openingLitres: 1000, received: 500, pricePerLitre: 90,
      tripsDay: null, tripsNight: null, tonnageDay: null, tonnageNight: null, remarks: "", reason: "",
      lines: [...a.lines, { ...a.lines[0], id: null, assetId: assets[1], registration: "TEST-2", litres: 0,
        startMeter: null, closeMeter: null, run: null, trips: null, breakdown: false, remarks: "No Work" }],
    }, { submit: { place: null } });
    await submitReport(db, admin, siteB, now, b.version);
    const { rows } = fleetSummary(await fleetRegister(db, admin));
    // TEST-1 broke down, TEST-2 is idle from No Work, TEST-3 was typed with a space and still found.
    expect(rows).toMatchObject([{ category: "Tipper", total: 3, states: { working: 1, breakdown: 1, idle: 1, unset: 0 }, papers: { insuranceOn: { expired: 1, ok: 1, missing: 1, due: 0 } } }]);
    expect((await fleetRegister(db, only(SEEDED_ROLES.Viewer, [siteB]))).map((m) => m.id)).toEqual([assets[2]]);
    await expect(fleetRegister(db, only(["dashboard.view"], [siteA]))).rejects.toThrow(Refused);
    expect(await waitingWork(db, admin)).toMatchObject({ expired: 1 });
  });

  it("runs every report for an administrator, and refuses the ones a role may not open", async () => {
    for (const { key } of dayReports(admin)) {
      const { columns, rows } = await runDayReport(db, admin, key, range());
      for (const row of rows) expect(row.cells, key).toHaveLength(columns.length);
      expect(new Set(rows.map((r) => r.id)).size, key).toBe(rows.length);
    }
    const director = only(SEEDED_ROLES.Director, [siteA]);
    expect(dayReports(director).map((r) => r.key)).toEqual(["suppliers", "open"]);
    await expect(runDayReport(db, director, "position", range())).rejects.toThrow(Refused);
    expect((await cells("breakdowns", only(SEEDED_ROLES.Viewer, [siteB])))).toEqual([]);
    expect((await cells("breakdowns"))).toHaveLength(1);
    expect((await cells("cost")).map((c) => c.slice(0, 6))).toEqual([["Site A", 500, 90, 45000, 100, 9000], ["Site B", 500, 90, 45000, 300, 27000]]);
  });

  it("records a download and needs the export permission", async () => {
    const { rows, filename } = await dayReportSheet(db, admin, "cost", range());
    expect(filename).toContain("cost-");
    expect(rows).toHaveLength(5);
    expect(await db.auditLog.count({ where: { action: "export.day_report" } })).toBe(1);
    await expect(dayReportSheet(db, only(["dashboard.view", "report.view"], [siteA]), "cost", range())).rejects.toThrow(Refused);
    await expect(dayReportSheet(db, admin, "constructor", range())).rejects.toThrow(Refused);
  });
});
