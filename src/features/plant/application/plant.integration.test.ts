// The register, import and custom field suite, against a real MySQL.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { addField } from "@/features/fields/application/fields";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { ALL_PERMISSIONS, SEEDED_ROLES } from "@/features/identity/domain/permissions";
import { getReport, saveReport } from "@/features/operations/application/reports";
import { today } from "@/features/operations/domain/report";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { addAssets, assetInput, disposeAsset, expiringDocuments, getAsset, listAssets, moveAsset, saveAsset } from "./assets";
import { importRegister } from "./import";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("plant register", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  let siteA = 0;
  let siteB = 0;
  let tipper = 0;

  const admin: AccessScope = { userId: "u", userName: "Admin", permissions: new Set(ALL_PERMISSIONS), sites: "all" };
  const manager = (): AccessScope => ({ userId: "m", userName: "Manager", permissions: new Set(SEEDED_ROLES["Site manager"]), sites: [siteA] });
  const machine = (over: Partial<Parameters<typeof assetInput.parse>[0] & object> = {}) => ({
    typeId: tipper, make: "Maker", model: "M1", registration: "TEST-1", chassis: "", engine: "", year: 2020, owner: "", statusId: null,
    statusReason: "", remarks: "", registeredOn: "", insuranceOn: "", fitnessOn: "", taxOn: "", permitOn: "", pollutionOn: "",
    taxLifetime: false, custom: {}, ...over,
  });
  const book = [{ sheet: "Master Data", data: [
    ["Title"],
    ["Machine Type", "Make", "S. N/Reg. No", "Site", "Insurance", "Operational Status"],
    ["Tipper", "Maker", "TEST-1", "Site A", "31-06-2026", "Working"],
    ["Excavator", "Maker", "TEST-2", "Camp Z", 46023, "Working"],
    ["Tipper", "Maker", "TEST-3", "Site A", 46023, "Working"],
  ] }];
  const run = (over: Partial<Parameters<typeof importRegister>[3]> = {}) =>
    importRegister(db, admin, book, { withProblems: false, createSites: false, commit: true, ...over });

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    siteA = (await db.site.create({ data: { name: "Site A", code: "A1" } })).id;
    siteB = (await db.site.create({ data: { name: "Site B", code: "B1" } })).id;
    tipper = (await db.listItem.create({ data: { listKey: "vehicle_type", label: "Tipper" } })).id;
    await db.listItem.create({ data: { listKey: "machine_status", label: "Working" } });
  });

  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("previews every problem and writes nothing", async () => {
    const preview = await run({ commit: false });
    expect(preview).toMatchObject({ total: 3, adding: 1, skipped: 2, newSites: ["Camp Z"], newTypes: ["Excavator"] });
    expect(preview.rows.filter((r) => r.problems.length).map((r) => r.row)).toEqual([3, 4]);
    expect(await db.asset.count()).toBe(0);
    expect(await db.site.count()).toBe(2);
  });

  it("imports clean rows, then the rest when asked, and never twice", async () => {
    await run();
    expect(await db.asset.count()).toBe(1);
    await run({ withProblems: true, createSites: true });
    expect(await db.asset.count()).toBe(3);
    expect(await run({ withProblems: true, createSites: true })).toMatchObject({ adding: 0, alreadyThere: 3 });
    expect((await db.site.findFirstOrThrow({ where: { name: "Camp Z" } })).code).toBe("CAMPZ");
    expect((await db.asset.findFirstOrThrow({ where: { registration: "TEST-1" } })).insuranceOn).toBeNull();
  });

  it("counts the rows that wait only for their sites", async () => {
    expect((await run({ commit: false })).needSites).toBe(1);
    expect((await run({ commit: false, createSites: true })).needSites).toBe(0);
  });

  it("adds several machines together, or none and names the row", async () => {
    await expect(addAssets(db, admin, [machine(), machine({ typeId: 999999 })], siteA)).rejects.toThrow("Row 2: Unknown machine type");
    expect(await db.asset.count()).toBe(0);
    const clerk: AccessScope = { ...manager(), permissions: new Set(["asset.view", "asset.manage"]) };
    await expect(addAssets(db, clerk, [machine()], siteB)).rejects.toThrow("Row 1: Choose one of your sites.");
    expect(await addAssets(db, admin, [machine(), machine({ registration: "TEST-2" })], siteA)).toBe(2);
    expect(await db.assetAssignment.count()).toBe(2);
  });

  it("keeps a site-limited person to their own machines", async () => {
    const mine = await saveAsset(db, admin, null, machine(), { siteId: siteA });
    const theirs = await saveAsset(db, admin, null, machine({ registration: "TEST-2" }), { siteId: siteB });
    await saveAsset(db, admin, null, machine({ registration: "TEST-3" }), { siteId: null });
    expect((await listAssets(db, manager())).map((a) => a.id)).toEqual([mine]);
    await expect(getAsset(db, manager(), theirs)).rejects.toThrow(Refused);
    await expect(saveAsset(db, manager(), null, machine(), { siteId: siteA })).rejects.toThrow(Refused);
    await expect(importRegister(db, manager(), book, { withProblems: false, createSites: false, commit: true })).rejects.toThrow(Refused);
    const keeper: AccessScope = { ...manager(), permissions: new Set(["asset.view", "asset.manage"]) };
    await expect(moveAsset(db, keeper, mine, siteB, today())).rejects.toThrow(Refused);
    await expect(saveAsset(db, keeper, theirs, machine(), { version: 1 })).rejects.toThrow(Refused);
  });

  it("keeps the history of moves and takes sold machines off the lists", async () => {
    const id = await saveAsset(db, admin, null, machine(), { siteId: siteA });
    await moveAsset(db, admin, id, siteB, today());
    expect((await getAsset(db, admin, id)).moves.map((m) => [m.site, m.to === null])).toEqual([["Site B", true], ["Site A", false]]);
    await disposeAsset(db, admin, id, "sold", today());
    expect(await listAssets(db, admin)).toEqual([]);
    expect(await listAssets(db, admin, { gone: true })).toHaveLength(1);
    await expect(moveAsset(db, admin, id, siteA, today())).rejects.toThrow("no longer in use");
    expect((await getAsset(db, admin, id)).moves.every((m) => m.to !== null)).toBe(true);
    await expect(disposeAsset(db, admin, id, "retired", today())).rejects.toThrow("no longer in use");
    await disposeAsset(db, admin, id, "back", today());
    expect((await getAsset(db, admin, id)).moves[0]).toMatchObject({ site: "Site B", to: null });
  });

  it("lists expired documents, and ignores lifetime tax", async () => {
    await saveAsset(db, admin, null, machine({ insuranceOn: "2020-01-01", taxOn: "2020-01-01", taxLifetime: true }), { siteId: siteA });
    expect((await expiringDocuments(db, admin)).map((d) => d.document)).toEqual(["Insurance"]);
  });

  it("lets a report name a machine only where it is", async () => {
    const id = await saveAsset(db, admin, null, machine({ registration: "New" }), { siteId: siteB });
    const line = { id: null, assetId: id, vehicleTypeId: tipper, vehicleCategory: "own" as const, purpose: null, registration: "New", litres: 1, startMeter: 1, closeMeter: 2, run: null,
      meterUnit: "hours" as const, holes: null, holeDepthFt: null, trips: null, tonnage: null, breakdown: false, remarks: "" };
    const report = { version: null, openingLitres: 10, received: 0, pricePerLitre: null, tripsDay: null, tripsNight: null,
      tonnageDay: null, tonnageNight: null, remarks: "", reason: "", lines: [line] };
    await expect(saveReport(db, admin, siteA, today(), report)).rejects.toThrow("not at this site");
    await saveReport(db, admin, siteB, today(), report);
    expect((await db.issueLine.findFirstOrThrow()).meterKey).toBe(`#${id}`);
  });

  it("accepts a register machine without a type instead of requiring a purpose", async () => {
    const id = await saveAsset(db, admin, null, machine({ registration: "TEST-UNTYPED" }), { siteId: siteA });
    // Model supports legacy imported machines without a type; new machine forms require one.
    await db.asset.update({ where: { id }, data: { typeId: null } });
    await saveReport(db, admin, siteA, today(), {
      version: null, openingLitres: 10, received: 0, pricePerLitre: null, tripsDay: null, tripsNight: null,
      tonnageDay: null, tonnageNight: null, remarks: "", reason: "", lines: [{
        id: null, assetId: id, vehicleTypeId: null, purpose: null, vehicleCategory: "hire", registration: "TEST-UNTYPED",
        litres: 1, startMeter: null, closeMeter: null, run: null, meterUnit: "hours",
        holes: null, holeDepthFt: null, trips: null, tonnage: null, breakdown: false, remarks: "",
      }],
    });
    const saved = (await getReport(db, admin, siteA, today())).report!.lines[0];
    expect(saved).toMatchObject({ assetId: id, vehicleTypeId: null, purpose: null, vehicleCategory: "hire" });
    expect(saved.vehicle).not.toBe("");
  });

  it("enforces a required field on reports and machines", async () => {
    await addField(db, admin, { entity: "report", label: "Weather", type: "choice", required: true, options: ["Dry", "Rain"] });
    await addField(db, admin, { entity: "asset", label: "Tank litres", type: "number", required: true, options: [] });
    await expect(saveAsset(db, admin, null, machine(), { siteId: siteA })).rejects.toThrow("Tank litres is required");
    const report = { version: null, openingLitres: 10, received: 0, pricePerLitre: null, tripsDay: null, tripsNight: null,
      tonnageDay: null, tonnageNight: null, remarks: "", reason: "", lines: [] };
    await expect(saveReport(db, admin, siteA, today(), report)).rejects.toThrow("Weather is required");
    const field = await db.fieldDefinition.findFirstOrThrow({ where: { label: "Weather" } });
    await saveReport(db, admin, siteA, today(), { ...report, custom: { [field.id]: "Rain" } });
    expect((await getReport(db, admin, siteA, today())).report!.custom).toEqual({ [field.id]: "Rain" });
  });
});
