import { describe, expect, it } from "vitest";
import { isPrivateAddress } from "./address";
import { isDue, toKeep, warning } from "./schedule";

const at = (iso: string) => ({ at: new Date(iso) });

describe("schedule", () => {
  it("is due once a day from the set India time", () => {
    const before = new Date("2026-01-01T20:29:00Z"); // 01:59 IST on the 2nd
    const after = new Date("2026-01-01T20:30:00Z");
    expect(isDue(before, "02:00", new Date("2026-01-01T00:00:00Z"))).toBe(false);
    expect(isDue(after, "02:00", new Date("2026-01-01T00:00:00Z"))).toBe(true);
    expect(isDue(after, "02:00", after)).toBe(false);
    expect(isDue(after, "02:00", null)).toBe(true);
  });

  it("keeps the last 48 hours, then the newest of recent days and months", () => {
    const [a, b, c, d, e] = [at("2026-03-03T01:00:00Z"), at("2026-03-03T00:00:00Z"), at("2026-03-02T00:00:00Z"), at("2026-02-10T00:00:00Z"), at("2026-01-10T00:00:00Z")];
    expect([...toKeep([e, c, a, d, b], 2, 2)]).toEqual([a, b, c, d]);
    expect([...toKeep([a], 0, 0)]).toEqual([a]);
  });

  it("warns when nothing recent and good exists", () => {
    const now = new Date("2026-01-03T00:00:00Z");
    expect(warning({ destinations: 0, lastGood: null, lastFailed: false }, now)).toContain("not set up");
    expect(warning({ destinations: 1, lastGood: now, lastFailed: true }, now)).toContain("failed");
    expect(warning({ destinations: 1, lastGood: new Date("2026-01-01T00:00:00Z"), lastFailed: false }, now)).toContain("26 hours");
    expect(warning({ destinations: 1, lastGood: now, lastFailed: false }, now)).toBeNull();
  });
});

describe("addresses", () => {
  it("refuses anything inside the server's networks", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.2", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "0.0.0.0"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["52.95.1.1", "142.250.1.1", "2607:f8b0::1"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});
