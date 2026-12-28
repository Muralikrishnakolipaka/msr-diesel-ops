import { describe, expect, it } from "vitest";
import { placeInput, timeNow, windowOpen } from "./entry";

describe("entry window", () => {
  it("is open between its ends, and always when not set", () => {
    expect(["17:59", "18:00", "23:00", "23:01"].map((t) => windowOpen(t, "18:00", "23:00"))).toEqual([false, true, true, false]);
    expect(windowOpen("03:00", "", "")).toBe(true);
  });

  it("can run over midnight", () => {
    expect(["21:59", "22:00", "00:30", "06:00", "06:01"].map((t) => windowOpen(t, "22:00", "06:00"))).toEqual([false, true, true, true, false]);
  });

  it("reads the clock at the sites", () => {
    expect(timeNow(new Date("2026-01-01T18:45:00Z"))).toBe("00:15");
  });

  it("refuses a place that is not on the earth", () => {
    expect(placeInput.safeParse({ lat: 91, lng: 0, accuracy: 1 }).success).toBe(false);
    expect(placeInput.parse({ lat: 17.4, lng: 78.5, accuracy: 12.6 }).accuracy).toBe(13);
  });
});
