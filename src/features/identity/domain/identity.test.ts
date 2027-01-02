import { describe, expect, it } from "vitest";
import { coversPermissions, coversSites, type AccessScope } from "./access";
import { normalizeMobile, temporaryPassword } from "./credentials";

const manager: AccessScope = { userId: "u", userName: "M", permissions: new Set(["report.view"]), sites: [1, 2] };

describe("normalizeMobile", () => {
  it.each(["9000000001", "+91 90000 00001", "919000000001", "09000000001"])("accepts %s", (input) => {
    expect(normalizeMobile(input)).toBe("+919000000001");
  });
  it.each(["12345", "5000000001", "+1 9000000001", "90000000012"])("rejects %s", (input) => {
    expect(normalizeMobile(input)).toBeNull();
  });
});

describe("limits on what can be handed out", () => {
  it("refuses permissions the actor does not hold", () => {
    expect(coversPermissions(manager, ["report.view"])).toBe(true);
    expect(coversPermissions(manager, ["report.view", "user.manage"])).toBe(false);
  });
  it("refuses sites outside the actor's own", () => {
    expect(coversSites(manager, [2])).toBe(true);
    expect(coversSites(manager, [3])).toBe(false);
    expect(coversSites(manager, "all")).toBe(false);
  });
});

it("builds a temporary password long enough to accept", () => {
  expect(temporaryPassword((n) => new Uint8Array(n))).toMatch(/^\w{4}-\w{4}-\w{4}$/);
});
