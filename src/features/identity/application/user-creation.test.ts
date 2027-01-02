import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { AccessScope } from "../domain/access";
import { ALL_PERMISSIONS } from "../domain/permissions";
import { SITE_REQUIRED } from "../domain/site-assignment";
import { createUser, updateUser } from "./users";

const actor: AccessScope = { userId: "admin", userName: "Admin", roleName: "Administrator", permissions: new Set(ALL_PERMISSIONS), sites: "all" };
const input = { name: "Test user", mobile: "9000000003", roleId: 5, siteIds: [], allSites: false };
const role = { id: 5, name: "Viewer", permissions: [] };

describe("user site assignment validation", () => {
  it("validates missing sites before database writes, including edits", async () => {
    const transaction = vi.fn();
    const db = { $transaction: transaction } as unknown as PrismaClient;
    await expect(createUser(db, actor, input)).rejects.toThrow(SITE_REQUIRED);
    await expect(updateUser(db, actor, "target", input)).rejects.toThrow(SITE_REQUIRED);
    expect(transaction).not.toHaveBeenCalled();
  });
  it("refuses a nonexistent site before attempting user or credential creation", async () => {
    const tx = { site: { count: vi.fn().mockResolvedValue(0) }, role: { findUnique: vi.fn().mockResolvedValue(role) }, user: { create: vi.fn() }, account: { create: vi.fn() } };
    const db = { $transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as PrismaClient;
    await expect(createUser(db, actor, { ...input, siteIds: [999] })).rejects.toThrow("sites no longer exist");
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.account.create).not.toHaveBeenCalled();
  });
  it.each([
    [{ deletedAt: new Date(), allSites: true, sites: [] }, "deleted account"],
    [{ deletedAt: null, allSites: false, sites: [] }, "existing user needs a site assignment"],
    [{ deletedAt: null, allSites: true, sites: [] }, "already has an account"],
  ])("gives a specific non-destructive duplicate message (%o)", async (existing, message) => {
    const tx = { role: { findUnique: vi.fn().mockResolvedValue(role) }, user: { findUnique: vi.fn().mockResolvedValue({ ...existing, role }), create: vi.fn() }, account: { create: vi.fn() } };
    const db = { $transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => fn(tx) } as unknown as PrismaClient;
    await expect(createUser(db, actor, { ...input, allSites: true })).rejects.toThrow(message);
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.account.create).not.toHaveBeenCalled();
  });
});
