import { describe, expect, it } from "vitest";
import { dprCoverage, isNoWork, type AssignedMachine, type DprLine } from "./dpr";

const roster: AssignedMachine[] = [
  { id: 1, typeId: 2, registration: "AP01AB1234", label: "Tipper A" },
  { id: 2, typeId: 3, registration: "", label: "Crusher B" },
];
const line = (over: Partial<DprLine> = {}): DprLine => ({
  id: null, assetId: 1, registration: "AP01AB1234", vehicleCategory: "own",
  remarks: "", breakdown: false, startMeter: null, closeMeter: null, run: null,
  trips: null, tonnage: null, holes: null, ...over,
});
describe("mandatory DPR roster", () => {
  it("requires all assigned machines and evidence of work or explicit idle/breakdown", () => {
    expect(dprCoverage(roster, []).accounted).toBe(0);
    expect(dprCoverage(roster, [line()]).accounted).toBe(0);
    expect(dprCoverage(roster, [line({ startMeter: 10, closeMeter: 12 })]).accounted).toBe(1);
    expect(dprCoverage(roster, [line({ remarks: "No Work" }), line({ assetId: 2, registration: "", breakdown: true })]).accounted).toBe(2);
  });
  it("normalizes No Work and does not accept contradictory work figures", () => {
    expect(isNoWork("  NO   work  ")).toBe(true);
    expect(isNoWork("No Work in the morning only")).toBe(false);
    expect(dprCoverage(roster.slice(0, 1), [line({ remarks: "No Work", trips: 1 })]).accounted).toBe(0);
    expect(dprCoverage(roster.slice(0, 1), [line({ remarks: "No Work", breakdown: true })]).accounted).toBe(0);
    expect(dprCoverage(roster.slice(0, 1), [line({ remarks: "Working" })]).accounted).toBe(1);
  });
  it("matches a legacy manual registration only when unambiguous and unlinked", () => {
    expect(dprCoverage(roster, [line({ assetId: null, registration: "ap-01-ab-1234", remarks: "No Work" })]).accounted).toBe(1);
    expect(dprCoverage(roster, [line({ assetId: 999, remarks: "No Work" })]).accounted).toBe(0);
    expect(dprCoverage(roster, [line({ assetId: null, registration: "", remarks: "No Work" })]).accounted).toBe(0);
  });
  it("counts registered crusher shared fuel only once and reads component work", () => {
    const fuel = line({ assetId: 2, registration: "", crusherGroup: "Crusher B", crusherRole: "fuel" });
    const jaw = line({ assetId: null, registration: "", crusherGroup: "Crusher B", crusherRole: "jaw", run: 3 });
    expect(dprCoverage(roster.slice(1), [fuel, jaw]).accounted).toBe(1);
    expect(dprCoverage(roster.slice(1), [{ ...fuel, remarks: "No Work" }, jaw]).accounted).toBe(0);
    expect(dprCoverage(roster.slice(1), [{ ...fuel, remarks: "No Work" }]).accounted).toBe(1);
  });
});
