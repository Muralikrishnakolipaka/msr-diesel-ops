// Analytics against a real MySQL: who sees which sites, and that the figures add up.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addField } from "@/features/fields/application/fields";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { ALL_PERMISSIONS, SEEDED_ROLES } from "@/features/identity/domain/permissions";
import { saveReport } from "@/features/operations/application/reports";
import { addDays, today } from "@/features/operations/domain/report";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { listDashboards, runChart, saveChart, saveDashboard } from "./charts";
import { fleet, periodStock, stockOutlook, usage } from "./insights";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("analytics", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  let siteA = 0;
  let siteB = 0;
  let tipper = 0;
  let water = 0;
  let viewerRole = 0;

  const admin: AccessScope = { userId: "u", userName: "Admin", permissions: new Set(ALL_PERMISSIONS), sites: "all" };
  const viewer = (): AccessScope => ({ userId: "v", userName: "Viewer", permissions: new Set(SEEDED_ROLES.Viewer), sites: [siteA] });

  const enter = (siteId: number, litres: number) =>
    saveReport(db, admin, siteId, today(), {
      version: null, openingLitres: 1000, received: 500, pricePerLitre: 90, tripsDay: null, tripsNight: null, tonnageDay: null, tonnageNight: null,
      remarks: "", reason: "",
      lines: [{
        id: null, vehicleTypeId: tipper, vehicleCategory: "hire", purpose: null, registration: "TEST-1", litres, startMeter: 10, closeMeter: 20, run: null, meterUnit: "hours",
        holes: null, holeDepthFt: null, trips: 4, tonnage: null, breakdown: true, remarks: "", custom: { [water]: "25" },
      }],
    });

  const chart = { source: "lines" as const, op: "sum" as const, measure: "litres", group: "site", shape: "bar" as const, days: 30 as const };
  const range = () => ({ from: addDays(today(), -6), to: today() });

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    siteA = (await db.site.create({ data: { name: "Site A", code: "A1" } })).id;
    siteB = (await db.site.create({ data: { name: "Site B", code: "B1" } })).id;
    tipper = (await db.listItem.create({ data: { listKey: "vehicle_type", label: "Tipper" } })).id;
    viewerRole = (await db.role.create({ data: { name: "Viewer" } })).id;
    await db.user.create({ data: { id: "v", name: "Viewer", phoneNumber: "+919000000002", email: "v@example.invalid", roleId: viewerRole } });
    await addField(db, admin, { entity: "line", label: "Water (L)", type: "number", required: false, options: [] });
    water = (await db.fieldDefinition.findFirstOrThrow()).id;
    await enter(siteA, 100);
    await enter(siteB, 300);
  });

  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("charts a custom field and shows a viewer only their own sites", async () => {
    expect((await runChart(db, admin, chart)).points).toEqual([{ label: "Site B", value: 300 }, { label: "Site A", value: 100 }]);
    expect((await runChart(db, viewer(), chart)).points).toEqual([{ label: "Site A", value: 100 }]);
    expect((await runChart(db, viewer(), { ...chart, measure: `field:${water}` })).points).toEqual([{ label: "Site A", value: 25 }]);
    await expect(runChart(db, viewer(), chart, { siteId: siteB })).rejects.toThrow(Refused);
  });

  it("keeps every screen's figures inside the viewer's sites", async () => {
    expect((await stockOutlook(db, viewer())).map((s) => [s.site, s.left])).toEqual([["Site A", 1400]]);
    expect((await periodStock(db, viewer(), range())).now).toMatchObject({ received: 500, used: 100, cost: 9000 });
    const used = await usage(db, viewer(), range());
    expect(used.total).toMatchObject({ litres: 100, perHour: 10, perTrip: 25 });
    expect(used.bySite.map((s) => s.label)).toEqual(["Site A"]);
    const state = await fleet(db, viewer(), range());
    expect(state).toMatchObject({ breakdownRate: 100, discipline: { missing: [] } });
    await expect(usage(db, viewer(), { ...range(), siteId: siteB })).rejects.toThrow(Refused);
  });

  it("lets only chart builders save, and shares dashboards by role", async () => {
    await expect(saveChart(db, viewer(), null, "Mine", chart)).rejects.toThrow(Refused);
    await expect(saveChart(db, admin, null, "Bad", { ...chart, measure: "secret" })).rejects.toThrow(Refused);
    const id = await saveChart(db, admin, null, "Litres by site", chart);
    const other = (await db.role.create({ data: { name: "Other" } })).id;
    await saveDashboard(db, admin, null, { name: "For all", chartIds: [id], roleIds: [] });
    await saveDashboard(db, admin, null, { name: "For others", chartIds: [id], roleIds: [other] });
    await saveDashboard(db, admin, null, { name: "For viewers", chartIds: [], roleIds: [viewerRole] });
    expect((await listDashboards(db, viewer())).map((d) => d.name)).toEqual(["For all", "For viewers"]);
    expect(await listDashboards(db, admin)).toHaveLength(3);
    const later = await saveChart(db, admin, null, "A first by name", chart);
    const forAll = (await listDashboards(db, admin))[0];
    await saveDashboard(db, admin, forAll.id, { name: forAll.name, chartIds: [later, id], roleIds: [] });
    expect((await listDashboards(db, admin))[0].chartIds).toEqual([id, later]);
  });
});
