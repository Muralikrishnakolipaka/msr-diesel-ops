import { describe, expect, it } from "vitest";
import { type FleetMachine, fleetSummary, machinesBehind, machineState, mergeLastEntry, withPapers } from "./fleet-summary";
import type { RegisterAsset } from "./register-stats";

const asset = (over: Partial<RegisterAsset>): RegisterAsset => ({
  id: 1, site: "Site A", siteId: 1, type: "Tipper", make: "", model: "", owner: "", status: "", year: null, registration: "TEST-1", chassis: "", engine: "",
  taxLifetime: false, insuranceOn: null, fitnessOn: null, taxOn: null, permitOn: null, pollutionOn: null, ...over,
});
const machine = (over: Partial<RegisterAsset>, last?: { date: string; breakdown: boolean }): FleetMachine => {
  const a = asset(over);
  return { ...a, state: machineState(a.status, last), lastEntry: last?.date ?? null, papers: withPapers(a, "2026-12-30", "2027-01-29") };
};

describe("fleet summary", () => {
  it("believes a recent daily entry over the register, and the register when there is none", () => {
    expect(machineState("Working", { date: "2026-12-29", breakdown: true })).toBe("breakdown");
    expect(machineState("Breakdown", { date: "2026-12-29", breakdown: false })).toBe("working");
    expect(machineState(" idle ")).toBe("idle");
    expect(machineState("In workshop")).toBe("unset");
    expect(machineState("")).toBe("unset");
  });

  it("uses No Work for idle and gives newer work precedence, with breakdown winning on the same date", () => {
    const idle = { date: "2026-12-29", breakdown: false, idle: true };
    const work = { date: "2026-12-30", breakdown: false, idle: false };
    expect(machineState("Working", idle)).toBe("idle");
    expect(machineState("Idle", mergeLastEntry(idle, work))).toBe("working");
    expect(machineState("Working", mergeLastEntry(idle, { ...idle, breakdown: true }))).toBe("breakdown");
    expect(machineState("Idle", mergeLastEntry(idle, { ...idle, idle: false }))).toBe("working");
  });

  const fleet = [
    machine({ id: 1, insuranceOn: "2026-12-29", status: "Working" }),
    machine({ id: 2, insuranceOn: "2026-12-30", status: "Idle", taxLifetime: true }),
    machine({ id: 3, insuranceOn: "2027-06-01" }, { date: "2026-12-30", breakdown: true }),
    machine({ id: 4, type: "Excavator" }),
    machine({ id: 5, type: "" }),
  ];

  it("counts every machine once per question, with unnamed types last", () => {
    const { rows, all } = fleetSummary(fleet);
    expect(rows.map((r) => [r.category, r.total])).toEqual([["Tipper", 3], ["Excavator", 1], ["Not recorded", 1]]);
    expect(rows[0].states).toEqual({ working: 1, idle: 1, breakdown: 1, unset: 0 });
    // A paper that ends today is still valid today, so it is due and not expired.
    expect(rows[0].papers.insuranceOn).toEqual({ expired: 1, due: 1, ok: 1, missing: 0 });
    expect(rows[0].papers.taxOn).toEqual({ expired: 0, due: 0, ok: 1, missing: 2 });
    for (const row of [...rows, all]) {
      expect(Object.values(row.states).reduce((a, b) => a + b)).toBe(row.total);
      for (const papers of Object.values(row.papers)) expect(Object.values(papers).reduce((a, b) => a + b)).toBe(row.total);
    }
  });

  it("lists exactly the machines each count stands for", () => {
    const { rows } = fleetSummary(fleet);
    for (const row of rows) {
      for (const [state, count] of Object.entries(row.states)) expect(machinesBehind(fleet, { type: row.category, state })).toHaveLength(count);
      for (const [doc, papers] of Object.entries(row.papers)) for (const [paper, count] of Object.entries(papers)) expect(machinesBehind(fleet, { type: row.category, doc, paper })).toHaveLength(count);
    }
    expect(machinesBehind(fleet, { paper: "expired" }).map((m) => m.id)).toEqual([1]);
  });
});
