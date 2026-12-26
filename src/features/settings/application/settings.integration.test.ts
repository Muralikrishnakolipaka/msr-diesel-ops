// Settings, the activity log and the address limit, against a real MySQL.
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { listActivity } from "@/features/audit/application/log";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { ALL_PERMISSIONS, SEEDED_ROLES } from "@/features/identity/domain/permissions";
import { isLockedOut, MAX_ADDRESS_FAILURES, MAX_FAILURES, recordFailedSignIn, recordWrongPassword, tooManyWrongPasswords } from "@/features/identity/application/sign-in-limit";
import { skipTwoStep } from "@/features/identity/application/two-step";
import { saveReport } from "@/features/operations/application/reports";
import { addDays, today } from "@/features/operations/domain/report";
import { createSite } from "@/features/sites/application/sites";
import { connect } from "@/infrastructure/connect";
import { toLogoPng } from "@/infrastructure/image";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { getSettings, saveSettings } from "./settings";
import { DEFAULTS } from "../domain/settings";

const url = process.env.TEST_DATABASE_URL;
const pixel = () => sharp({ create: { width: 2, height: 2, channels: 3, background: "#fff" } }).jpeg().toBuffer();

describe.skipIf(!url)("settings and activity", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  const admin: AccessScope = { userId: "u", userName: "Admin", permissions: new Set(ALL_PERMISSIONS), sites: "all" };

  beforeEach(() => emptyTestDatabase(owner));
  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  const report = {
    version: null, openingLitres: 100, received: 0, pricePerLitre: null, tripsDay: null, tripsNight: null,
    tonnageDay: null, tonnageNight: null, remarks: "", reason: "", lines: [],
  };

  it("starts from the defaults and follows a changed lock period", async () => {
    expect(await getSettings(db)).toEqual(DEFAULTS);
    const site = await db.site.create({ data: { name: "A", code: "A" } });
    const manager: AccessScope = { userId: "m", userName: "M", permissions: new Set(SEEDED_ROLES["Site manager"]), sites: [site.id] };
    const old = addDays(today(), -5);
    await expect(saveReport(db, manager, site.id, old, report)).rejects.toThrow("older than 3 days");
    await saveSettings(db, admin, { ...DEFAULTS, lockDays: 10 });
    await expect(saveReport(db, manager, site.id, old, report)).resolves.toBeDefined();
  });

  it("is changed only with permission, and rejects nonsense", async () => {
    const manager: AccessScope = { userId: "m", userName: "M", permissions: new Set(SEEDED_ROLES["Site manager"]), sites: "all" };
    await expect(saveSettings(db, manager, DEFAULTS)).rejects.toThrow(Refused);
    await expect(saveSettings(db, admin, { ...DEFAULTS, lockDays: -1 })).rejects.toThrow();
  });

  it("re-encodes a logo and refuses anything that is not a picture", async () => {
    expect((await toLogoPng(await pixel())).slice(1, 4)).toEqual(new Uint8Array(Buffer.from("PNG")));
    await expect(toLogoPng(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).rejects.toThrow(Refused);
    await expect(toLogoPng(Buffer.from("not a picture"))).rejects.toThrow(Refused);
  });

  it("shows a limited reader only their own sites' entries", async () => {
    const a = (await createSite(db, admin, { name: "Site A", code: "A1" })).id;
    await createSite(db, admin, { name: "Site B", code: "B1" });
    await saveSettings(db, admin, DEFAULTS);
    const limited: AccessScope = { ...admin, sites: [a] };
    expect((await listActivity(db, limited, {})).entries.map((e) => e.siteId)).toEqual([a]);
    expect((await listActivity(db, admin, {})).entries).toHaveLength(3);
    await expect(listActivity(db, limited, { siteId: a + 1 })).rejects.toThrow(Refused);
    await expect(listActivity(db, { ...admin, permissions: new Set() }, {})).rejects.toThrow(Refused);
  });

  it("blocks an address that keeps failing, whatever number it tries", async () => {
    for (let i = 0; i < MAX_ADDRESS_FAILURES; i++) await recordFailedSignIn(db, `+9190000001${String(i).padStart(2, "0")}`, "203.0.113.9");
    expect(await isLockedOut(db, "+919000000199", "203.0.113.9")).toBe(true);
    expect(await isLockedOut(db, "+919000000199", "203.0.113.10")).toBe(false);
  });

  it("stops a session that keeps guessing the current password, and nobody else's", async () => {
    for (let i = 0; i < MAX_FAILURES - 1; i++) await recordWrongPassword(db, { userId: "g", userName: "G" });
    expect(await tooManyWrongPasswords(db, "g")).toBe(false);
    await recordWrongPassword(db, { userId: "g", userName: "G" });
    expect(await tooManyWrongPasswords(db, "g")).toBe(true);
    expect(await tooManyWrongPasswords(db, "h")).toBe(false);
  });
});

describe.skipIf(!url)("skipping two-step", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("works once, for 15 days", async () => {
    await emptyTestDatabase(owner);
    const role = await db.role.create({ data: { name: "R" } });
    await db.user.create({ data: { id: "s", name: "S", phoneNumber: "+919000000008", email: "s@example.invalid", roleId: role.id } });
    const actor = { userId: "s", userName: "S" };
    const now = new Date("2026-01-01T00:00:00Z");
    await skipTwoStep(db, actor, now);
    expect((await db.user.findUniqueOrThrow({ where: { id: "s" } })).twoStepDueAt).toEqual(new Date("2026-01-16T00:00:00Z"));
    await expect(skipTwoStep(db, actor, now)).rejects.toThrow("only once");
  });
});
