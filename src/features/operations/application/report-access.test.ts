import { describe, expect, it } from "vitest";
import { type AccessScope } from "@/features/identity/domain/access";
import { SITE_MANAGER } from "@/features/identity/domain/permissions";
import { addDays, today } from "../domain/report";
import { requireSiteManagerWritable, siteManagerReadOnly } from "./report-access";

const manager: AccessScope = {
  roleName: SITE_MANAGER, userId: "test", userName: "Test", permissions: new Set(["report.create", "report.edit"]), sites: [1],
};
describe("site manager report access", () => {
  it("allows today's new report and draft but not a submitted or verified one", () => {
    expect(siteManagerReadOnly(manager, today(), null)).toBe(false);
    expect(siteManagerReadOnly(manager, today(), "draft")).toBe(false);
    expect(siteManagerReadOnly(manager, today(), "submitted")).toBe(true);
    expect(siteManagerReadOnly(manager, today(), "verified")).toBe(true);
  });

  it("blocks older dates including drafts and days with no report", () => {
    for (const status of [null, "draft", "submitted", "verified"] as const) {
      expect(() => requireSiteManagerWritable(manager, addDays(today(), -1), status)).toThrow("read-only");
    }
  });

  it("does not change other roles' correction rights", () => {
    expect(siteManagerReadOnly({ ...manager, roleName: "Office checker" }, addDays(today(), -1), "submitted")).toBe(false);
  });
});
