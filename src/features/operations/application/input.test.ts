import { describe, expect, it } from "vitest";
import { requireVehicleEntries, reportInput } from "./input";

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
