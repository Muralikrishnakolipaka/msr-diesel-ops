import { chainStock, stockFlags } from "./report";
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

describe("typed stock figures", () => {
  const day = { date: "2026-01-01", received: 100, used: 40, adjustment: 0 };

  it("keeps a typed balance and carries it to the next day", () => {
    const [first, second] = chainStock(500, [{ ...day, usedTyped: 60, closingTyped: 700 }, { ...day, date: "2026-01-02" }]);
    expect(first).toMatchObject({ opening: 500, used: 60, closing: 700 });
    expect(second).toMatchObject({ opening: 700, used: 40, closing: 760 });
  });

  it("flags what was typed differently from the calculation", () => {
    const flagged = stockFlags(
      { openingTyped: 500, usedTyped: 1650, balanceTyped: 500, opening: 500, received: 1650, adjustment: 0, used: 1650 },
      500,
      100,
    );
    expect(flagged).toEqual(["Used 1650 L was typed; the vehicles add up to 100 L."]);
  });
});
