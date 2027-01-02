// The linked log against a real MySQL. "owner" stands for someone with full access to the database.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import type { AccessScope } from "@/features/identity/domain/access";
import { exportActivity, listActivity } from "./log";
import { record } from "./record";
import { checkLog, purgeLog, sealNew } from "./seal";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("proof in the activity log", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  const admin: AccessScope = { userId: "a", userName: "Admin", permissions: new Set(["audit.view"]), sites: "all", origin: { address: "203.0.113.9", device: "Chrome on Android" } };
  const payment = "1a2b3c4d-0000-4000-8000-000000000001";
  const write = (n: number, at?: Date) => at
    ? owner.auditLog.create({ data: { at, actorName: "Old", action: "site.updated", subjectType: "site", subjectId: String(n) } })
    : record(db, { actor: admin, action: "payment.approved", subjectType: "payment", subjectId: payment, siteId: n, before: { amount: "10", supplier: "Sree Traders" }, after: { supplier: "Sree Traders", amount: String(n) } });
  const ids = async () => (await db.auditLog.findMany({ orderBy: { id: "asc" } })).map((e) => e.id);

  beforeEach(() => emptyTestDatabase(owner));
  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("links every entry once and finds nothing wrong in an untouched log", async () => {
    for (let n = 1; n <= 3; n++) await write(n);
    expect(await sealNew(db)).toBe(3);
    expect(await sealNew(db)).toBe(0);
    const first = await checkLog(db, admin);
    expect(first).toMatchObject({ linked: 3, waiting: 0, found: 0, noted: null });
    // The check is itself an entry, and the fingerprint moves on without losing the one noted.
    await sealNew(db);
    const second = await checkLog(db, admin, first.fingerprint!.toLowerCase());
    expect(second).toMatchObject({ linked: 4, found: 0, noted: true });
    expect(second.fingerprint).not.toBe(first.fingerprint);
  });

  it("finds an entry that was changed and one that was deleted, even with its link", async () => {
    for (let n = 1; n <= 5; n++) await write(n);
    await sealNew(db);
    const [, changed, deleted, erased] = await ids();
    await owner.auditLog.update({ where: { id: changed }, data: { actorName: "Someone else" } });
    await owner.auditLog.delete({ where: { id: deleted } });
    await owner.auditLog.delete({ where: { id: erased } });
    await owner.auditSeal.delete({ where: { auditId: erased } });
    const { found, findings } = await checkLog(db, admin);
    expect(found).toBe(3);
    expect(findings).toEqual([{ entry: String(changed), problem: "changed" }, { entry: String(deleted), problem: "missing" }, { entry: String(erased + BigInt(1)), problem: "out of order" }]);
  });

  it("shows by an earlier fingerprint that the whole log was rebuilt or cut short", async () => {
    for (let n = 1; n <= 3; n++) await write(n);
    await sealNew(db);
    const { fingerprint } = await checkLog(db, admin);
    await owner.auditSeal.deleteMany();
    await owner.auditLog.update({ where: { id: (await ids())[0] }, data: { actorName: "Someone else" } });
    await sealNew(db);
    expect(await checkLog(db, admin, fingerprint!)).toMatchObject({ found: 0, noted: false });
    await expect(checkLog(db, admin, "abc")).rejects.toThrow("five groups");
  });

  it("cannot be rewritten by the application, nor checked by someone limited to some sites", async () => {
    await write(1);
    await sealNew(db);
    await expect(db.auditSeal.updateMany({ data: { hash: "x" } })).rejects.toThrow();
    await expect(db.auditSeal.deleteMany()).rejects.toThrow();
    await expect(checkLog(db, { ...admin, sites: [1] })).rejects.toThrow("every site");
    await expect(checkLog(db, { ...admin, permissions: new Set() })).rejects.toThrow();
  });

  it("links an entry that appears after a later one, and entries stay whole through a purge", async () => {
    await write(1, new Date("2020-01-01"));
    await write(2, new Date("2020-01-02"));
    await write(3);
    const [one, two] = await ids();
    const late = await owner.auditLog.delete({ where: { id: two } });
    await sealNew(db);
    await owner.auditLog.create({ data: { ...late, before: undefined, after: undefined } });
    expect(await sealNew(db)).toBe(1);
    expect(await checkLog(db, admin)).toMatchObject({ linked: 3, found: 0 });
    await sealNew(db);
    expect(await purgeLog(owner, new Date("2025-01-01"))).toBe(1);
    expect(await ids()).not.toContain(one);
    await sealNew(db);
    expect((await checkLog(db, admin)).found).toBe(0);
    // Cutting the beginning off without the record of a purge is found.
    await owner.auditLog.deleteMany({ where: { action: "activity.purged" } });
    expect((await checkLog(db, admin)).findings.map((f) => f.problem)).toContain("out of order");
  });

  it("keeps who, where and about what, and finds it again", async () => {
    await write(1);
    await write(2);
    await record(db, { actor: admin, action: "user.signed_out", subjectType: "user", subjectId: "a" });
    const search = async (text: string, actor = admin) => (await listActivity(db, actor, { search: text })).entries.length;
    expect((await listActivity(db, admin, {})).entries[0]).toMatchObject({ subjectName: "Admin", address: "203.0.113.9", device: "Chrome on Android" });
    expect([await search("PAY-1A2B3C4D"), await search(payment), await search("sree"), await search("android"), await search("%"), await search("nobody")]).toEqual([2, 2, 2, 3, 0, 0]);
    expect(await search("sree", { ...admin, sites: [2] })).toBe(1);
    expect(await search("sree", { ...admin, sites: [] })).toBe(0);
    await sealNew(db);
    const file = await exportActivity(db, admin, { search: "sree" });
    expect([file.entries.length, file.fingerprint?.length]).toEqual([2, 24]);
    expect(await db.auditLog.count({ where: { action: "activity.exported" } })).toBe(1);
    await expect(exportActivity(db, { ...admin, permissions: new Set() }, {})).rejects.toThrow();
  });
});
