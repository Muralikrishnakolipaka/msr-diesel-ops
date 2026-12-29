import { describe, expect, it } from "vitest";
import { requireVehicleCategories, reportInput } from "./input";

const line = {
  id: null, assetId: null, vehicleTypeId: 1, purpose: null, registration: "TEST", litres: 1,
  startMeter: null, closeMeter: null, run: null, meterUnit: "hours" as const, holes: null,
  holeDepthFt: null, trips: null, tonnage: null, breakdown: false, remarks: "",
};
const report = {
  version: null, openingLitres: 100, received: 0, pricePerLitre: null, tripsDay: null, tripsNight: null,
  tonnageDay: null, tonnageNight: null, remarks: "", reason: "",
};

describe("daily vehicle category", () => {
  it("requires a selection for each machine, regardless of how it was entered", () => {
    expect(() => requireVehicleCategories([
      { vehicleTypeId: 1, ownershipType: "own" },
      { vehicleTypeId: 2, ownershipType: null },
    ])).toThrow("Line 2: Select Own or Hire");
    expect(() => requireVehicleCategories([{ vehicleTypeId: null, assetId: 1 }])).toThrow("Select Own or Hire");
    expect(() => requireVehicleCategories([
      { vehicleTypeId: 1, ownershipType: "own" }, { vehicleTypeId: 2, ownershipType: "hire" },
      { vehicleTypeId: null, assetId: null },
    ])).not.toThrow();
  });

  it("keeps legacy inputs readable but refuses missing or invalid categories for new entries", () => {
    const legacy = reportInput.parse({ ...report, lines: [line] });
    expect(legacy.lines[0].ownershipType).toBeNull();
    expect(() => requireVehicleCategories(legacy.lines)).toThrow("Select Own or Hire");
    expect(reportInput.safeParse({ ...report, lines: [{ ...line, ownershipType: "unknown" }] }).success).toBe(false);
    for (const ownershipType of ["own", "hire"] as const) {
      expect(() => requireVehicleCategories(reportInput.parse({ ...report, lines: [{ ...line, ownershipType }] }).lines)).not.toThrow();
    }
  });
});
