import { describe, expect, it } from "vitest";
import { closingStock, daysOfCover } from "./stock";

describe("closingStock", () => {
  it("adds what arrived and takes away what was used", () => {
    expect(closingStock({ opening: 1000, received: 500, used: 300 })).toBe(1200);
  });

  it("does not drift on fractional litres", () => {
    expect(closingStock({ opening: 0.1, received: 0.2, used: 0.3 })).toBe(0);
  });

  it("reports a shortfall as a negative figure", () => {
    expect(closingStock({ opening: 100, received: 0, used: 150 })).toBe(-50);
  });
});

describe("daysOfCover", () => {
  it("counts whole days only", () => {
    expect(daysOfCover(1000, 300)).toBe(3);
  });

  it("is unknown when nothing is being used", () => {
    expect(daysOfCover(1000, 0)).toBeNull();
  });

  it("is zero when the tank is short", () => {
    expect(daysOfCover(-50, 300)).toBe(0);
  });
});
