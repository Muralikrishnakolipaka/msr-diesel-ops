// The access suite: every use case tried by the wrong person, against a real MySQL.
// Run with `docker compose run --rm test`. Skipped where no test database is configured.
import { verifyPassword } from "better-auth/crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { createSite, listSites, updateSite } from "@/features/sites/application/sites";
import { Refused } from "../domain/access";
import { SEEDED_ROLES, SITE_MANAGER } from "../domain/permissions";
import { loadActor } from "./actor";
import { saveRole } from "./roles";
import { isLockedOut, MAX_FAILURES, recordFailedSignIn } from "./sign-in-limit";
import { createUser, listUsers, resetPassword, resetTwoStep, setUserActive, updateUser } from "./users";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("access rules", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  let ids: { admin: string; siteA: number; siteB: number; role: Record<string, number> };

  const scopeOf = async (userId: string) => (await loadActor(db, userId))!.scope;
  const add = async (actorId: string, mobile: string, role: string, siteIds: number[], allSites = false) =>
    createUser(db, await scopeOf(actorId), { name: `Person ${mobile}`, mobile, roleId: ids.role[role], siteIds, allSites });

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    const role: Record<string, number> = {};
    for (const [name, permissions] of Object.entries({ ...SEEDED_ROLES, "Site lead": ["user.manage", "report.view", "asset.view", "dashboard.view", "report.export"] })) {
      const created = await db.role.create({ data: { name, isSystem: true, permissions: { create: permissions.map((permission) => ({ permission })) } } });
      role[name] = created.id;
    }
    const siteA = (await db.site.create({ data: { name: "Site A", code: "A1" } })).id;
    const siteB = (await db.site.create({ data: { name: "Site B", code: "B1" } })).id;
    await db.user.create({ data: { id: "admin", name: "Admin", email: "a@mobile.invalid", phoneNumber: "+919000000001", roleId: role.Administrator, allSites: true } });
    ids = { admin: "admin", siteA, siteB, role };
  });

  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("creates a user with a hashed temporary password and logs it", async () => {
    const { id, password } = await add(ids.admin, "9000000002", "Site manager", [ids.siteA]);
    const account = await db.account.findFirstOrThrow({ where: { userId: id } });
    expect(account.password).not.toContain(password);
    expect(await verifyPassword({ hash: account.password!, password })).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id } })).mustChangePassword).toBe(true);
    expect(await db.auditLog.count({ where: { action: "user.created", subjectId: id } })).toBe(1);
  });

  it("refuses every administration use case to someone without the permission", async () => {
    const { id } = await add(ids.admin, "9000000002", "Site manager", [ids.siteA]);
    const manager = await scopeOf(id);
    const person = { name: "X Y", roleId: ids.role.Viewer, siteIds: [ids.siteA], allSites: false };
    const attempts = [
      () => listUsers(db, manager),
      () => createUser(db, manager, { ...person, mobile: "9000000009" }),
      () => updateUser(db, manager, ids.admin, person),
      () => resetPassword(db, manager, ids.admin),
      () => resetTwoStep(db, manager, ids.admin),
      () => setUserActive(db, manager, ids.admin, false),
      () => saveRole(db, manager, null, { name: "New", permissions: [] }),
      () => createSite(db, manager, { name: "Site C", code: "C1" }),
      () => updateSite(db, manager, ids.siteA, { name: "Renamed", code: "A1", active: true }),
    ];
    for (const attempt of attempts) await expect(attempt()).rejects.toThrow(Refused);
  });

  it("shows only the person's own sites", async () => {
    const { id } = await add(ids.admin, "9000000002", "Site manager", [ids.siteB]);
    expect((await listSites(db, await scopeOf(id))).map((s) => s.name)).toEqual(["Site B"]);
  });

  it("refuses all-sites or empty assignments for Site managers when creating or updating", async () => {
    const admin = await scopeOf(ids.admin);
    await expect(add(ids.admin, "9000000002", SITE_MANAGER, [], true)).rejects.toThrow("assigned sites");
    await expect(add(ids.admin, "9000000002", SITE_MANAGER, [])).rejects.toThrow("assigned sites");
    const { id } = await add(ids.admin, "9000000002", SITE_MANAGER, [ids.siteB]);
    await expect(updateUser(db, admin, id, { name: "Person", roleId: ids.role[SITE_MANAGER], allSites: true, siteIds: [] }))
      .rejects.toThrow("assigned sites");
    expect((await scopeOf(id)).sites).toEqual([ids.siteB]);
    await expect(saveRole(db, admin, ids.role[SITE_MANAGER], { name: SITE_MANAGER, permissions: ["report.view", "report.delete"] }))
      .rejects.toThrow("Site manager");
  });

  it("fails closed for legacy all-sites managers and ignores elevated permissions", async () => {
    const { id } = await add(ids.admin, "9000000002", SITE_MANAGER, [ids.siteA]);
    await db.user.update({ where: { id }, data: { allSites: true } });
    await db.rolePermission.create({ data: { roleId: ids.role[SITE_MANAGER], permission: "report.delete" } });
    const restricted = await scopeOf(id);
    expect(restricted.sites).toEqual([ids.siteA]);
    expect(restricted.permissions.has("report.delete")).toBe(false);
    await db.userSite.deleteMany({ where: { userId: id } });
    expect(await listSites(db, await scopeOf(id))).toEqual([]);
  });

  it("keeps a limited user manager inside their own sites and permissions", async () => {
    const lead = (await add(ids.admin, "9000000002", "Site lead", [ids.siteA])).id;
    const other = (await add(ids.admin, "9000000003", "Viewer", [ids.siteB])).id;
    const scope = await scopeOf(lead);

    expect((await listUsers(db, scope)).map((u) => u.id)).toEqual([lead]);
    for (const target of [ids.admin, other]) await expect(resetPassword(db, scope, target)).rejects.toThrow(Refused);
    await expect(add(lead, "9000000004", "Administrator", [ids.siteA])).rejects.toThrow(Refused);
    await expect(add(lead, "9000000004", "Viewer", [ids.siteB])).rejects.toThrow(Refused);
    await expect(add(lead, "9000000004", "Viewer", [], true)).rejects.toThrow(Refused);
    await expect(add(lead, "9000000004", "Viewer", [ids.siteA])).resolves.toBeDefined();
  });

  it("never loses the last active administrator", async () => {
    const admin = await scopeOf(ids.admin);
    const demoted = { name: "Admin", roleId: ids.role.Viewer, siteIds: [], allSites: true };
    await expect(updateUser(db, admin, ids.admin, demoted)).rejects.toThrow("only active administrator");
    await expect(setUserActive(db, admin, ids.admin, false)).rejects.toThrow(Refused);

    const second = (await add(ids.admin, "9000000002", "Administrator", [], true)).id;
    await expect(updateUser(db, await scopeOf(second), ids.admin, demoted)).resolves.toBeUndefined();
  });

  it("ends sessions and trusted phones on reset and deactivation", async () => {
    const { id } = await add(ids.admin, "9000000002", "Viewer", [ids.siteA]);
    const signIn = async () => {
      const expiresAt = new Date(Date.now() + 60_000);
      await db.session.create({ data: { id: crypto.randomUUID(), userId: id, token: crypto.randomUUID(), expiresAt } });
      await db.verification.create({ data: { id: crypto.randomUUID(), identifier: "trust-device-x", value: id, expiresAt } });
    };
    const left = async () => (await db.session.count({ where: { userId: id } })) + (await db.verification.count({ where: { value: id } }));
    for (const act of [resetPassword, resetTwoStep]) {
      await signIn();
      await act(db, await scopeOf(ids.admin), id);
      expect(await left()).toBe(0);
    }
    await signIn();
    await setUserActive(db, await scopeOf(ids.admin), id, false);
    expect(await left()).toBe(0);
    expect(await loadActor(db, id)).toBeNull();
  });

  it("locks a mobile number after repeated failures", async () => {
    for (let i = 0; i < MAX_FAILURES; i++) await recordFailedSignIn(db, "+919000000005");
    expect(await isLockedOut(db, "+919000000005")).toBe(true);
    expect(await isLockedOut(db, "+919000000006")).toBe(false);
  });

  it("cannot rewrite or delete the activity log with the application account", async () => {
    await recordFailedSignIn(db, "+919000000005");
    await expect(db.auditLog.updateMany({ data: { action: "nothing" } })).rejects.toThrow();
    await expect(db.auditLog.deleteMany()).rejects.toThrow();
  });
});
