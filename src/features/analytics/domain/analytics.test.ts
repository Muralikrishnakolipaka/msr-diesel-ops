import { describe, expect, it } from "vitest";
import { addDays } from "@/features/operations/domain/report";
import { type ChartDefinition, chartProblem, type Row, summarise, topWithOther } from "./chart";
import { change, dailyUse, forecast, forecastError, monthEnd, need, previousRange, runOut, unusualDay, unusualRate } from "./stats";

/** `count` reported days ending 2026-12-31, each using what `use` says. */
const days = (count: number, use: (i: number) => number = () => 100) =>
  Array.from({ length: count }, (_, i) => ({ date: addDays("2026-12-31", i - count + 1), used: use(i) }));

describe("stock forecasts", () => {
  it("says nothing until it has enough days", () => {
    expect(dailyUse(days(13))).toBeNull();
    expect(runOut(1000, days(13), "2026-12-31")).toBeNull();
    expect(need(days(27), "2026-12-31", 7)).toBeNull();
    expect(unusualDay(days(13))).toBeNull();
    expect(forecastError(days(28))).toBeNull();
  });

  it("works out cover, run-out and order-by", () => {
    expect(runOut(1000, days(14), "2026-12-31")).toEqual({ cover: 10, date: "2027-01-10", orderBy: "2027-01-08" });
    expect(runOut(50, days(14), "2026-12-31")).toEqual({ cover: 0, date: "2026-12-31", orderBy: "2026-12-31" });
  });

  it("follows the weekly pattern", () => {
    // Sundays use nothing.
    const sundaysOff = days(56).map((d) => ({ ...d, used: new Date(d.date).getUTCDay() === 0 ? 0 : 100 }));
    expect(need(sundaysOff, "2026-12-31", 7)).toEqual({ litres: 600, low: 600, high: 600 });
    expect(forecastError(sundaysOff)).toBe(0);
  });

  it("widens the range when use varies", () => {
    const result = forecast(days(56, (i) => (i % 14 < 7 ? 80 : 120)), "2027-01-01", 7);
    expect(result.litres).toBe(700);
    expect(result.low).toBeLessThan(700);
    expect(result.high).toBeGreaterThan(700);
  });

  it("finishes the month from what is used so far", () => {
    expect(monthEnd(days(30), "2026-12-31")).toBe(3000);
    expect(monthEnd(days(30).map((d) => ({ ...d, date: addDays(d.date, -16) })), "2026-12-15")).toBe(3100);
  });

  it("flags only what is well above usual", () => {
    expect(unusualDay(days(20, (i) => (i === 19 ? 131 : 100)))).toMatchObject({ used: 131, usual: 100 });
    expect(unusualDay(days(20, (i) => (i === 19 ? 130 : 100)))).toBeNull();
    const readings = (count: number, last: number) =>
      Array.from({ length: count }, (_, i) => ({ date: addDays("2026-12-01", i), rate: i === count - 1 ? last : 10 }));
    expect(unusualRate(readings(10, 14))).toMatchObject({ rate: 14, usual: 10 });
    expect(unusualRate(readings(9, 14))).toBeNull();
  });

  it("compares with the period before", () => {
    expect(previousRange("2026-12-01", "2026-12-31")).toEqual({ from: "2026-10-31", to: "2026-11-30" });
    expect([change(110, 100), change(1, 0), change(null, 5)]).toEqual([10, null, null]);
  });
});

describe("charts", () => {
  const def = (over: Partial<ChartDefinition>): ChartDefinition => ({ source: "lines", op: "sum", measure: "litres", group: "type", shape: "bar", days: 30, ...over });
  const row = (date: string, type: string, litres: number, site = "A"): Row => ({ date, keys: { type, site }, values: { litres, left: litres } });
  const rows = [row("2026-12-07", "Tipper", 10), row("2026-12-08", "Drill", 30), row("2026-12-14", "Tipper", 5)];

  it("totals, averages and counts by group", () => {
    expect(summarise(rows, def({}))).toEqual([{ label: "Drill", value: 30 }, { label: "Tipper", value: 15 }]);
    expect(summarise(rows, def({ op: "avg", group: "none" }))).toEqual([{ label: "Total", value: 15 }]);
    expect(summarise(rows, def({ group: "week" }))).toEqual([{ label: "2026-12-07", value: 40 }, { label: "2026-12-14", value: 5 }]);
  });

  it("takes the latest level per site, not the sum of days", () => {
    const stock = [row("2026-12-01", "", 500), row("2026-12-02", "", 400), row("2026-12-01", "", 100, "B")];
    expect(summarise(stock, def({ source: "stock", measure: "left", group: "none" }))).toEqual([{ label: "Total", value: 500 }]);
  });

  it("folds the small ones into Other", () => {
    const points = [5, 4, 3, 2].map((value) => ({ label: String(value), value }));
    expect(topWithOther(points, 3)).toEqual([points[0], points[1], { label: "Other", value: 5 }]);
  });

  it("accepts only what fits the data", () => {
    const fields = [{ id: 7, entity: "line" as const, label: "Water (L)", type: "number" as const, required: false, options: [], archived: false }];
    expect(chartProblem(def({ measure: "field:7" }), fields)).toBeNull();
    expect(chartProblem(def({ source: "stock", measure: "field:7", group: "site" }), fields)).not.toBeNull();
    expect(chartProblem(def({ measure: "password" }), fields)).not.toBeNull();
    expect(chartProblem(def({ group: "status" }), fields)).not.toBeNull();
    expect(chartProblem(def({ shape: "line" }), fields)).not.toBeNull();
    expect(chartProblem(def({ shape: "tile" }), fields)).not.toBeNull();
  });
});
