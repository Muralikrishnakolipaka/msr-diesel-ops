import { describe, expect, it } from "vitest";
import { requireVehicleEntries, reportInput, validateVehicleRows } from "./input";

const row = {
  id: null, assetId: null, vehicleTypeId: 1, purpose: null, registration: "TEST", litres: 1,
  startMeter: null, closeMeter: null, run: null, meterUnit: "hours" as const, holes: null,
  holeDepthFt: null, trips: null, tonnage: null, breakdown: false, remarks: "",
};
const report = {
  version: null, openingLitres: 100, received: 0, pricePerLitre: null, tripsDay: null, tripsNight: null,
  tonnageDay: null, tonnageNight: null, remarks: "", reason: "",
};

describe("daily vehicle entries", () => {
  it("rejects duplicate normalized registrations and duplicate register ids", () => {
    const parsed = reportInput.parse({ ...report, lines: [
      { ...row, assetId: 4, registration: "AP 01 AB 1234", vehicleCategory: "own" },
      { ...row, vehicleTypeId: null, manualVehicleName: "Tipper", registration: "ap-01-ab-1234", vehicleCategory: "hire" },
    ] }).lines;
    expect(() => validateVehicleRows(parsed)).toThrow("This vehicle has already been entered for the selected site and date.");
    expect(() => validateVehicleRows([parsed[0], { ...parsed[0], registration: "OTHER" }])).toThrow("This vehicle has already been entered");
    expect(() => validateVehicleRows([parsed[0]])).not.toThrow();
    const legacy = parsed.map((l, i) => ({ ...l, id: i + 1 }));
    expect(() => validateVehicleRows(legacy, legacy)).not.toThrow();
    expect(() => validateVehicleRows([...legacy, parsed[0]], legacy)).toThrow("This vehicle has already been entered");
  });

  it("requires manual registration but not crusher component registrations", () => {
    const manual = { ...row, vehicleTypeId: null, manualVehicleName: "Tipper", registration: "NA", vehicleCategory: "own" as const };
    expect(() => requireVehicleEntries([manual])).toThrow("valid registration");
    const group = reportInput.parse({ ...report, lines: (["fuel", "jaw", "cone", "screen"] as const).map(crusherRole => ({
      ...row, vehicleTypeId: null, registration: "", crusherGroup: "Plant A", crusherRole, litres: crusherRole === "fuel" ? 600 : 0,
      vehicleCategory: "own", startMeter: crusherRole === "fuel" ? null : 3, closeMeter: crusherRole === "fuel" ? null : 8,
    })) }).lines;
    expect(() => requireVehicleEntries(group)).not.toThrow();
    expect(() => validateVehicleRows(group)).not.toThrow();
    expect(() => validateVehicleRows(group.slice(0, 3))).toThrow("Each crusher group needs");
    expect(() => validateVehicleRows(group.map(l => l.crusherRole === "jaw" ? { ...l, litres: 600 } : l))).toThrow("Enter HSD once");
    expect(() => validateVehicleRows([...group, ...group])).toThrow("This vehicle has already been entered");
  });

  it("requires the category on every selected vehicle", () => {
    const parsed = reportInput.parse({ ...report, lines: [{ ...row, vehicleCategory: "own" }, row] });
    expect(parsed.lines[1].vehicleCategory).toBeNull();
    expect(() => requireVehicleEntries(parsed.lines)).toThrow("Line 2: Select Own or Hire");
    expect(() => requireVehicleEntries(reportInput.parse({ ...report, lines: [{ ...row, vehicleCategory: "own" }, { ...row, vehicleCategory: "hire" }] }).lines)).not.toThrow();
    expect(reportInput.safeParse({ ...report, lines: [{ ...row, vehicleCategory: "unknown" }] }).success).toBe(false);
  });

  it("requires a vehicle and allows a register machine without a type", () => {
    const blank = { ...row, vehicleTypeId: null };
    expect(reportInput.safeParse({ ...report, lines: [blank] }).success).toBe(false);
    const registered = { ...blank, assetId: 3, vehicleCategory: "hire" as const };
    expect(() => requireVehicleEntries(reportInput.parse({ ...report, lines: [registered] }).lines)).not.toThrow();
    expect(() => requireVehicleEntries([{ ...registered, vehicleCategory: null }])).toThrow("Select Own or Hire");
  });

  it("preserves only an existing purpose-only line, never a new one", () => {
    const legacy = { ...row, id: 10, vehicleTypeId: null, purpose: "Welding", vehicleCategory: null };
    expect(() => requireVehicleEntries([legacy], [legacy])).not.toThrow();
    expect(() => requireVehicleEntries([{ ...legacy, id: null }], [legacy])).toThrow("Select a vehicle");
    expect(() => requireVehicleEntries([{ ...legacy, purpose: "Another purpose" }], [legacy])).toThrow("Select a vehicle");
    expect(() => requireVehicleEntries([legacy], [{ ...legacy, vehicleTypeId: 1 }])).toThrow("Select a vehicle");
    expect(() => requireVehicleEntries(reportInput.parse({ ...report, lines: [legacy] }).lines, [legacy])).not.toThrow();
  });
});
