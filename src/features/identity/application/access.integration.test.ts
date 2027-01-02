// The access suite: every use case tried by the wrong person, against a real MySQL.
// Run with `docker compose run --rm test`. Skipped where no test database is configured.
import { verifyPassword } from "better-auth/crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { createSite, listSites, updateSite } from "@/features/sites/application/sites";
import { Refused } from "../domain/access";
import { SEEDED_ROLES } from "../domain/permissions";
import { loadActor } from "./actor";
import { saveRole } from "./roles";
import { isLockedOut, MAX_FAILURES, recordFailedSignIn } from "./sign-in-limit";
import { createUser, deleteUser, listArchivedUsers, listUsers, resetPassword, resetTwoStep, restoreUser, setUserActive, signOutOwnDevices, updateUser } from "./users";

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
    // The lead may delegate Viewer access, but never permissions beyond that role.
    const roles = {
      ...SEEDED_ROLES,
      "Site lead": ["user.manage", ...SEEDED_ROLES.Viewer],
      "Legacy site lead": ["user.manage", "report.view", "asset.view", "dashboard.view", "report.export"],
    };
    for (const [name, permissions] of Object.entries(roles)) {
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

  it("rejects missing or invalid sites without reserving a mobile and permits a corrected retry", async () => {
    const mobile = "9000000002";
    await expect(add(ids.admin, mobile, "Viewer", [])).rejects.toThrow("Choose at least one site");
    await expect(add(ids.admin, mobile, "Viewer", [2_000_000_000])).rejects.toThrow("selected sites no longer exist");
    expect(await db.user.count({ where: { phoneNumber: "+91" + mobile } })).toBe(0);
    expect(await db.account.count()).toBe(0);
    expect(await db.auditLog.count({ where: { action: "user.created" } })).toBe(0);
    const added = await add(ids.admin, mobile, "Viewer", [ids.siteA, ids.siteA]);
    expect(await db.userSite.count({ where: { userId: added.id } })).toBe(1);
    expect(await db.account.count({ where: { userId: added.id } })).toBe(1);
    expect((await listUsers(db, await scopeOf(ids.admin))).map(u => u.id)).toContain(added.id);
  });

  it("rolls back identity, site assignments and credentials when the final audit write fails", async () => {
    const actor = await scopeOf(ids.admin);
    // actorId is limited to VARCHAR(36); this forces the final insert to fail in MySQL strict mode.
    const request = { mobile: "9000000002", name: "Retry user", roleId: ids.role.Viewer, siteIds: [ids.siteA], allSites: false };
    await expect(createUser(db, { ...actor, userId: "x".repeat(80) }, request)).rejects.toThrow();
    expect(await db.user.count({ where: { phoneNumber: "+919000000002" } })).toBe(0);
    expect(await db.userSite.count()).toBe(0);
    expect(await db.account.count()).toBe(0);
    expect(await db.auditLog.count({ where: { action: "user.created" } })).toBe(0);
    await expect(createUser(db, actor, request)).resolves.toBeDefined();
  });

  it("shows and repairs an incomplete legacy account without creating a duplicate identity", async () => {
    const actor = await scopeOf(ids.admin);
    const id = "legacy-incomplete";
    await db.user.create({ data: { id, name: "Legacy user", phoneNumber: "+919000000002", email: "919000000002@mobile.invalid", roleId: ids.role.Viewer } });
    expect(await loadActor(db, id)).toBeNull();
    expect((await listUsers(db, actor)).find(u => u.id === id)).toMatchObject({ sites: [], accounts: [] });
    await expect(add(ids.admin, "9000000002", "Viewer", [ids.siteA])).rejects.toThrow("existing user needs a site assignment");
    await expect(resetPassword(db, actor, id)).rejects.toThrow("Choose at least one site");
    await updateUser(db, actor, id, { name: "Legacy user", allSites: false, roleId: ids.role.Viewer, siteIds: [ids.siteA] });
    const { password } = await resetPassword(db, actor, id);
    const account = await db.account.findFirstOrThrow({ where: { userId: id } });
    expect(await verifyPassword({ hash: account.password!, password })).toBe(true);
    expect(await db.user.count({ where: { phoneNumber: "+919000000002" } })).toBe(1);
    expect((await loadActor(db, id))?.scope.sites).toEqual([ids.siteA]);
  });

  it("explains archived duplicates and permits only explicit same-person recovery with new credentials", async () => {
    const actor = await scopeOf(ids.admin);
    const { id } = await add(ids.admin, "9000000002", "Viewer", [ids.siteA]);
    const lead = (await add(ids.admin, "9000000003", "Site lead", [ids.siteA])).id;
    await deleteUser(db, actor, id);
    expect((await listArchivedUsers(db, actor)).map(u => u.id)).toContain(id);
    await expect(listArchivedUsers(db, await scopeOf(lead))).rejects.toThrow(Refused);
    await expect(add(ids.admin, "9000000002", "Viewer", [ids.siteA])).rejects.toThrow("deleted account");
    const input = { name: "Do not replace original name", roleId: ids.role.Viewer, allSites: false, siteIds: [ids.siteB] };
    await expect(restoreUser(db, await scopeOf(lead), id, input)).rejects.toThrow(Refused);
    await expect(restoreUser(db, actor, id, { ...input, siteIds: [] })).rejects.toThrow("Choose at least one site");
    expect(await loadActor(db, id)).toBeNull();
    const { password } = await restoreUser(db, actor, id, input);
    const restored = await db.user.findUniqueOrThrow({ where: { id } });
    expect(restored).toMatchObject({ id, name: "Person 9000000002", active: true, deletedAt: null, mustChangePassword: true, twoFactorEnabled: false });
    expect((await loadActor(db, id))?.scope.sites).toEqual([ids.siteB]);
    expect(await db.user.count({ where: { phoneNumber: "+919000000002" } })).toBe(1);
    expect(await verifyPassword({ hash: (await db.account.findFirstOrThrow({ where: { userId: id } })).password!, password })).toBe(true);
    expect(await db.auditLog.count({ where: { subjectId: id, action: "user.restored" } })).toBe(1);
  });

  it("accepts just one creation when the same mobile is submitted concurrently", async () => {
    const request = () => add(ids.admin, "9000000002", "Viewer", [ids.siteA]);
    const outcomes = await Promise.allSettled([request(), request()]);
    expect(outcomes.filter(value => value.status === "fulfilled")).toHaveLength(1);
    expect(await db.user.count({ where: { phoneNumber: "+919000000002" } })).toBe(1);
    expect(await db.account.count()).toBe(1);
    expect(await db.userSite.count()).toBe(1);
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
      () => deleteUser(db, manager, ids.admin),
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

  it("refuses to delegate newly added Viewer permissions to a manager who lacks them", async () => {
    const lead = (await add(ids.admin, "9000000002", "Legacy site lead", [ids.siteA])).id;
    const scope = await scopeOf(lead);
    expect(scope.permissions.has("indent.view")).toBe(false);
    expect(scope.permissions.has("service.view")).toBe(false);
    await expect(add(lead, "9000000004", "Viewer", [ids.siteA])).rejects.toThrow(Refused);
    expect(await db.user.count({ where: { phoneNumber: "+919000000004" } })).toBe(0);
  });

  it("never loses the last active administrator", async () => {
    const admin = await scopeOf(ids.admin);
    const demoted = { name: "Admin", roleId: ids.role.Viewer, siteIds: [], allSites: true };
    await expect(updateUser(db, admin, ids.admin, demoted)).rejects.toThrow("only active administrator");
    await expect(setUserActive(db, admin, ids.admin, false)).rejects.toThrow(Refused);

    const second = (await add(ids.admin, "9000000002", "Administrator", [], true)).id;
    await expect(updateUser(db, await scopeOf(second), ids.admin, demoted)).resolves.toBeUndefined();
  });

  it("archives a removed user, revokes their credentials and keeps their identity", async () => {
    const admin = await scopeOf(ids.admin);
    const id = (await add(ids.admin, "9000000002", "Payment user", [ids.siteA])).id;
    await db.session.create({ data: { id: "deleted-session", token: "deleted-token", userId: id, expiresAt: new Date(Date.now() + 60_000) } });
    const lead = (await add(ids.admin, "9000000003", "Site lead", [ids.siteA])).id;
    await expect(deleteUser(db, await scopeOf(lead), id)).rejects.toThrow(Refused);
    await expect(deleteUser(db, admin, ids.admin)).rejects.toThrow("own account");
    await deleteUser(db, admin, id);
    expect(await loadActor(db, id)).toBeNull();
    expect(await db.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ active: false, deletedAt: expect.any(Date), name: "Person 9000000002" });
    expect(await db.account.count({ where: { userId: id } })).toBe(0);
    expect(await db.session.count({ where: { userId: id } })).toBe(0);
    expect((await listUsers(db, admin)).map((u) => u.id)).not.toContain(id);
    await expect(setUserActive(db, admin, id, true)).rejects.toThrow(Refused);
    await expect(resetPassword(db, admin, id)).rejects.toThrow(Refused);
    expect(await db.auditLog.count({ where: { action: "user.deleted", subjectId: id } })).toBe(1);
  });

  it("ignores extra database permissions on Payment user and prevents editing the fixed role", async () => {
    const admin = await scopeOf(ids.admin);
    const id = (await add(ids.admin, "9000000002", "Payment user", [ids.siteA])).id;
    await db.rolePermission.createMany({ data: ["user.manage", "payment.approve", "dashboard.view"].map(permission => ({ roleId: ids.role["Payment user"], permission })) });
    const actor = await scopeOf(id);
    expect([...actor.permissions]).toEqual(["payment.view", "payment.create", "payment.export"]);
    expect(actor.sites).toEqual([ids.siteA]);
    await expect(listUsers(db, actor)).rejects.toThrow(Refused);
    await expect(saveRole(db, admin, ids.role["Payment user"], { name: "Payment user", permissions: ["user.manage"] })).rejects.toThrow("fixed payment-only");
  });

  it("signs a person out of all their own devices, and nobody else", async () => {
    const { id } = await add(ids.admin, "9000000002", "Viewer", [ids.siteA]);
    const expiresAt = new Date(Date.now() + 60_000);
    for (const userId of [id, id, ids.admin]) {
      await db.session.create({ data: { id: crypto.randomUUID(), userId, token: crypto.randomUUID(), expiresAt } });
      await db.verification.create({ data: { id: crypto.randomUUID(), identifier: "trust-device-x", value: userId, expiresAt } });
    }
    await signOutOwnDevices(db, await scopeOf(id));
    expect((await db.session.findMany()).map((session) => session.userId)).toEqual([ids.admin]);
    expect((await db.verification.findMany()).map((trusted) => trusted.value)).toEqual([ids.admin]);
    expect(await db.auditLog.count({ where: { action: "user.signed_out_everywhere", subjectId: id } })).toBe(1);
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
