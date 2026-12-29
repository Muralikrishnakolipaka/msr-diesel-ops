import { verifyPassword } from "better-auth/crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { ALL_PERMISSIONS } from "../domain/permissions";
import { cleanData, createAdministrator, removeTwoStep, setPassword } from "./console";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("server console", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  const person = { mobile: "90000 00001", name: "First Admin", password: "not-a-real-password" };
  const account = () => db.account.findFirstOrThrow();

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    await db.role.create({ data: { name: "Administrator", isSystem: true, permissions: { create: ALL_PERMISSIONS.map((permission) => ({ permission })) } } });
  });

  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("creates an administrator with the chosen number and password, and logs it", async () => {
    await createAdministrator(db, person);
    const user = await db.user.findFirstOrThrow({ include: { role: true } });
    expect(user).toMatchObject({ phoneNumber: "+919000000001", allSites: true, mustChangePassword: false, role: { name: "Administrator" } });
    expect(await verifyPassword({ hash: (await account()).password!, password: person.password })).toBe(true);
    expect(await db.auditLog.count({ where: { action: "user.created" } })).toBe(1);
    await expect(createAdministrator(db, person)).rejects.toThrow("already has an account");
  });

  it("refuses a short password or a number that is not a mobile", async () => {
    await expect(createAdministrator(db, { ...person, password: "short" })).rejects.toThrow("characters");
    await expect(createAdministrator(db, { ...person, mobile: "12345" })).rejects.toThrow("10-digit");
    expect(await db.user.count()).toBe(0);
  });

  it("changes a password and removes the second step, ending sessions", async () => {
    await createAdministrator(db, person);
    const { id } = await db.user.findFirstOrThrow();
    await db.user.update({ where: { id }, data: { twoFactorEnabled: true } });
    const signIn = () => db.session.create({ data: { id: "s", token: "t", userId: id, expiresAt: new Date(Date.now() + 60_000) } });

    await signIn();
    await setPassword(db, person.mobile, "another-made-up-one");
    expect(await verifyPassword({ hash: (await account()).password!, password: "another-made-up-one" })).toBe(true);
    expect(await db.session.count()).toBe(0);

    await signIn();
    await removeTwoStep(db, person.mobile);
    expect((await db.user.findFirstOrThrow()).twoFactorEnabled).toBe(false);
    expect(await db.session.count()).toBe(0);
    await expect(setPassword(db, "9000000009", "another-made-up-one")).rejects.toThrow("No account");
  });

  it("cleans everything but the first administrator, who can still sign in", async () => {
    await expect(cleanData(owner)).rejects.toThrow("no administrator");
    await createAdministrator(db, person);
    await createAdministrator(db, { ...person, mobile: "9000000002", name: "Second Admin" });
    const site = await db.site.create({ data: { name: "Made-up Site", code: "MADEUP" } });
    await db.asset.create({ data: { siteId: site.id, registration: "XX00XX0001", make: "", model: "", chassis: "", engine: "", owner: "", statusReason: "", remarks: "" } });
    await db.dailyReport.create({
      data: {
        siteId: site.id, reportDate: new Date("2026-01-01"), received: 0, used: 0, adjustment: 0, opening: 10, closing: 10, remarks: "",
        createdBy: "test", lines: { create: { position: 0, registration: "XX00XX0001", meterKey: "", litres: 0, meterUnit: "hours", remarks: "" } },
      },
    });

    expect(await cleanData(owner)).toBe("First Admin");

    expect((await db.user.findMany()).map((u) => u.name)).toEqual(["First Admin"]);
    expect(await verifyPassword({ hash: (await account()).password!, password: person.password })).toBe(true);
    expect([await db.site.count(), await db.asset.count(), await db.dailyReport.count(), await db.issueLine.count()]).toEqual([0, 0, 0, 0]);
    expect((await db.auditLog.findMany()).map((a) => a.action)).toEqual(["database.cleaned"]);
  });
});
