import { describe, expect, it } from "vitest";
import { matching, NONE, type RegisterAsset, registerStats } from "./register-stats";

const machine = (over: Partial<RegisterAsset> & { id?: number }): RegisterAsset & { id: number } => ({
  id: 1, type: "Tipper", make: "Tata", model: "M1", registration: "R1", chassis: "C1", engine: "E1",
  year: 2024, owner: "Own", siteId: 1, site: "North", status: "",
  insuranceOn: null, fitnessOn: null, taxOn: null, permitOn: null, pollutionOn: null,
  taxLifetime: false, ...over,
});

const fleet = [
  machine({ insuranceOn: "2026-01-01" }),
  machine({ id: 2, make: " TATA ", year: 2010, insuranceOn: "2026-12-20", taxLifetime: true }),
  machine({ id: 3, type: "Drill", make: "", year: null, registration: "", chassis: "", site: "", siteId: null }),
];
const stats = registerStats(fleet, "2026-12-25", "2027-01-24");

describe("register figures", () => {
  it("counts a make typed two ways as one, with blanks last", () => {
    expect(stats.byMake).toEqual([{ label: "TATA", value: 2 }, { label: NONE, value: 1 }]);
    expect(stats.makes).toBe(1);
  });

  it("averages age over machines that have a year", () => {
    expect(stats.averageAge).toBe(9);
    expect(stats.byAge.map((b) => b.value)).toEqual([1, 0, 0, 1, 1]);
  });

  it("separates expired, current and unrecorded documents", () => {
    expect(stats.expired).toBe(2);
    expect(stats.unnumbered).toBe(1);
    expect(stats.documents.find((d) => d.label === "Tax")).toEqual({ label: "Tax", ok: 1, due: 0, expired: 0, missing: 2 });
  });

  it("filters by what a chart links to", () => {
    expect(matching(fleet, { make: "TATA", site: "North" }, "2026-12-25", "2027-01-24")).toHaveLength(2);
    expect(matching(fleet, { papers: "missing" }, "2026-12-25", "2027-01-24").map((a) => a.id)).toEqual([3]);
  });
});
