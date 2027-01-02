import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import { ALL_PERMISSIONS, PAYMENT_USER_PERMISSIONS } from "../domain/permissions";
import { loadActor } from "./actor";
import { homeOf } from "@/app/(app)/home/home-of";
import { dayReports, dayReportSheet } from "@/features/analytics/application/day-reports";

function fakeUser(extra: Record<string, unknown> = {}) {
  const user = { id: "pay", name: "Payment user", active: true, deletedAt: null, allSites: false, sites: [{siteId: 7}],
    role: { name: "Payment User", permissions: ALL_PERMISSIONS.map(permission => ({permission})) }, ...extra };
  return { user: {findUnique: vi.fn().mockResolvedValue(user)} } as unknown as PrismaClient;
}

describe("fixed payment role", () => {
  it("loads only the approved payment permissions even when stored grants are overbroad", async () => {
    const actor = (await loadActor(fakeUser(), "pay"))!.scope;
    expect([...actor.permissions]).toEqual([...PAYMENT_USER_PERMISSIONS]);
    expect(actor.sites).toEqual([7]);
    expect(homeOf(actor)).toBe("/payments");
    expect(dayReports(actor)).toEqual([]);
    await expect(dayReportSheet({} as PrismaClient, actor, "suppliers", {from:"2027-01-02",to:"2027-01-02"})).rejects.toThrow("permission");
  });

  it("rejects users without a site assignment, while all-sites accounts remain available", async () => {
    expect(await loadActor(fakeUser({sites: [], allSites: false}), "pay")).toBeNull();
    expect((await loadActor(fakeUser({sites: [], allSites: true}), "pay"))?.scope.sites).toBe("all");
  });

  it("never loads deleted accounts, even if an old active flag is set", async () => {
    expect(await loadActor(fakeUser({deletedAt: new Date()}), "pay")).toBeNull();
  });
});
