import { describe, expect, it } from "vitest";
import { chainStock, changes, drilledFeet, flags, isDate, isLocked, meterRun, today, totals, type Line } from "./report";

const line = (over: Partial<Line>): Line => ({
  id: null, vehicleTypeId: 1, purpose: null, registration: "", litres: 0, startMeter: null, closeMeter: null, run: null,
  meterUnit: "hours", holes: null, holeDepthFt: null, trips: null, tonnage: null, breakdown: false, remarks: "", ...over,
});

// The worked example in docs/specs/daily-report-sheet.md, with made-up registrations.
const sheet: Line[] = [
  line({ litres: 450, startMeter: 412.04, closeMeter: 418.25 }),
  line({ litres: 300, startMeter: 4876.7, closeMeter: 4894.4, holes: 18, holeDepthFt: 33 }),
  line({ litres: 250, closeMeter: 18, run: 18 }),
  line({ litres: 310, startMeter: 10990.4, closeMeter: 11008.2 }),
  line({ litres: 100, meterUnit: "km", startMeter: 53899, closeMeter: 53932, trips: 23, tonnage: 579.52 }),
  line({ litres: 100, meterUnit: "km", startMeter: 44412, closeMeter: 44449, trips: 24, tonnage: 618.25 }),
  line({ litres: 100, meterUnit: "km", startMeter: 2778.1, closeMeter: 2811.3, trips: 25, tonnage: 647.06 }),
  line({ litres: 20 }),
  line({ litres: 20, vehicleTypeId: null, purpose: "Welding" }),
];

describe("daily report", () => {
  it("reconciles the paper sheet", () => {
    expect(totals(sheet)).toEqual({ used: 1650, trips: 72, tonnage: 1844.83 });
    expect(chainStock(500, [{ date: "d", received: 1650, used: 1650, adjustment: 0 }])[0].closing).toBe(500);
    expect(sheet.map((l) => meterRun(l).run)).toEqual([6.21, 17.7, 18, 17.8, 33, 37, 33.2, null, null]);
    expect(drilledFeet(sheet[1])).toBe(594);
    const shifts = { tripsDay: 35, tripsNight: 37, tonnageDay: 902.84, tonnageNight: 941.99 };
    expect(flags(sheet, shifts, new Map())).toEqual(["Line 3: hours were typed, a reading is missing."]);
  });

  it("flags a gap, a backwards reading and shift totals that do not add up", () => {
    const lines = [line({ registration: "tp 01", startMeter: 12, closeMeter: 11, trips: 2 })];
    const found = flags(lines, { tripsDay: 1, tripsNight: null, tonnageDay: null, tonnageNight: null }, new Map([["TP01", 10]]));
    expect(found).toHaveLength(3);
  });

  it("carries stock forward with adjustments", () => {
    const days = chainStock(100, [
      { date: "1", received: 0, used: 30.1, adjustment: 0 },
      { date: "2", received: 50, used: 0.2, adjustment: -5 },
    ]);
    expect(days.map((d) => [d.opening, d.closing])).toEqual([[100, 69.9], [69.9, 114.7]]);
  });

  it("knows the site date, real dates and the lock period", () => {
    expect(today(new Date("2026-12-24T19:00:00Z"))).toBe("2026-12-25");
    expect(isDate("2026-02-30")).toBe(false);
    expect(isLocked("2026-12-22", "2026-12-25")).toBe(false);
    expect(isLocked("2026-12-21", "2026-12-25")).toBe(true);
  });

  it("lists only what changed", () => {
    expect(changes({ a: 1, b: 2 }, { a: 1, b: 3, c: "x" })).toEqual([
      { label: "b", from: "2", to: "3" },
      { label: "c", from: "—", to: "x" },
    ]);
  });
});
