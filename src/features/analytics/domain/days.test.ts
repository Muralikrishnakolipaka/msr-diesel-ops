import { describe, expect, it } from "vitest";
import { daysBetween, expectedDays } from "./days";

describe("expected report days", () => {
  it("starts with a site's stock and never runs past today", () => {
    const sites = [{ id: 1, name: "Site A", since: "2026-12-01" }, { id: 2, name: "Site B", since: "2026-12-30" }];
    expect(expectedDays(sites, "2026-12-29", "2027-01-05", "2026-12-30").map((d) => `${d.site} ${d.date}`)).toEqual(["Site A 2026-12-29", "Site A 2026-12-30", "Site B 2026-12-30"]);
  });
  it("counts days across a year end", () => expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3));
});
