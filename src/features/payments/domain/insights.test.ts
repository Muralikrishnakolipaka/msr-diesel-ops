import { describe, expect, it } from "vitest";
import { paymentInsights, type InsightRow } from "./insights";

const row = (date: string, amount: string, status: InsightRow["status"], supplier = "A"): InsightRow =>
  ({ date, amount, status, supplier, site: "Site A", submittedAt: null, decidedAt: null });

describe("payment insights", () => {
  const rows = [
    row("2026-12-30", "100.10", "approved"),
    row("2026-12-29", "200.20", "pending", "B"),
    row("2026-12-22", "100.10", "approved"),
    { ...row("2026-12-28", "0.00", "held"), submittedAt: new Date("2026-12-28T00:00:00Z"), decidedAt: new Date("2026-12-28T06:00:00Z") },
    row("2026-10-01", "50.00", "pending"),
  ];
  const got = paymentInsights(rows, "2026-12-30");

  it("adds money exactly and compares the last seven days with the seven before", () => {
    expect(got.raised.value).toBe(400.4);
    expect(got.raised.change).toBe(200);
    expect(got.approved.percent).toBe(50);
    expect(got.days).toHaveLength(30);
    expect(got.days.at(-1)).toMatchObject({ date: "2026-12-30", approved: 100.1 });
  });

  it("counts what is still waiting however old, and groups it by age", () => {
    expect(got.waiting).toMatchObject({ value: 250.2, count: 2, oldest: 90 });
    expect(got.ages.map((a) => a.count)).toEqual([1, 0, 0, 1]);
    expect(got.decision).toMatchObject({ hours: 6, returned: 1 });
    expect(got.suppliers.map((s) => [s.name, s.share])).toEqual([["A", 50], ["B", 50]]);
  });

  it("shows no comparison when there is nothing to compare", () => {
    const none = paymentInsights([], "2026-12-30");
    expect(none.raised.change).toBeNull();
    expect(none.approved.percent).toBeNull();
    expect(none.decision.hours).toBeNull();
  });
});
