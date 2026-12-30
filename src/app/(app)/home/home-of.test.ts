import { describe, expect, it } from "vitest";
import type { AccessScope } from "@/features/identity/domain/access";
import { SEEDED_ROLES } from "@/features/identity/domain/permissions";
import { homeOf } from "./home-of";

const as = (permissions: readonly string[]) => homeOf({ userId: "u", userName: "U", permissions: new Set(permissions), sites: "all" } as AccessScope);

describe("home page by role", () => {
  it("opens Analytics for everyone who reads figures and the site list for whoever enters the day", () => {
    expect(as(SEEDED_ROLES.Administrator ?? ["report.verify", "report.create", "dashboard.view"])).toBe("/analytics");
    expect(as(SEEDED_ROLES.Director)).toBe("/analytics");
    expect(as(SEEDED_ROLES.Viewer)).toBe("/analytics");
    expect(as(["report.view", "report.create", "dashboard.view"])).toBe("/home");
    expect(as(["report.view"])).toBe("/home");
  });
});
