import { describe, expect, it } from "vitest";
import { extendedExpiry, isRemembered, rememberedUntil } from "./session";

const start = new Date("2026-12-31T00:00:00Z");
const after = (hours: number) => new Date(start.getTime() + hours * 3_600_000);
const DAY = 24;

describe("how long a sign-in lasts", () => {
  it("never extends a short session", () => {
    const short = { createdAt: start, expiresAt: after(12) };
    expect(isRemembered(short)).toBe(false);
    expect(extendedExpiry(short, after(11))).toBeNull();
  });

  it("gives a remembered session seven days from its last use", () => {
    const session = { createdAt: start, expiresAt: rememberedUntil(start, start) };
    expect(session.expiresAt).toEqual(after(7 * DAY));
    expect(isRemembered(session)).toBe(true);
    expect(extendedExpiry(session, after(3 * DAY))).toEqual(after(10 * DAY));
  });

  it("writes at most once an hour", () => {
    const session = { createdAt: start, expiresAt: after(7 * DAY) };
    expect(extendedExpiry(session, after(0.5))).toBeNull();
    expect(extendedExpiry(session, after(1))).toEqual(after(7 * DAY + 1));
  });

  it("does not bring back a session that has run out", () => {
    expect(extendedExpiry({ createdAt: start, expiresAt: after(7 * DAY) }, after(7 * DAY))).toBeNull();
  });

  it("stops at ninety days however much it is used", () => {
    const late = { createdAt: start, expiresAt: after(89 * DAY) };
    expect(extendedExpiry(late, after(88 * DAY))).toEqual(after(90 * DAY));
    expect(extendedExpiry({ createdAt: start, expiresAt: after(90 * DAY) }, after(89 * DAY))).toBeNull();
  });
});
