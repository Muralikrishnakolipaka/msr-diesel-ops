import { describe, expect, it } from "vitest";
import { fingerprint, isFingerprint, linkOf, START, type SealedEntry } from "./chain";
import { changes, nameIn, subjectLink, subjectText } from "./describe";
import { deviceName } from "./device";

const entry: SealedEntry = {
  id: BigInt(7), at: new Date("2027-01-02T00:00:00Z"), actorId: "u", actorName: "A", action: "site.updated", subjectType: "site", subjectId: "1",
  subjectName: "Site", siteId: 1, address: null, device: null, before: { a: 1, b: { c: 2, d: 3 } }, after: null,
};

describe("the link of an entry", () => {
  it("does not depend on the order of keys, and changes with any part of the entry or the link before", () => {
    const link = linkOf(START, entry);
    expect(linkOf(START, { ...entry, before: { b: { d: 3, c: 2 }, a: 1 } })).toBe(link);
    const altered: Partial<SealedEntry>[] = [
      { id: BigInt(8) }, { at: new Date(0) }, { actorId: "v" }, { actorName: "B" }, { action: "x" }, { subjectType: "x" }, { subjectId: "2" }, { subjectName: "x" },
      { siteId: 2 }, { address: "x" }, { device: "x" }, { before: { a: 1, b: { c: 2, d: 4 } } }, { after: {} },
    ];
    for (const change of altered) expect(linkOf(START, { ...entry, ...change }), JSON.stringify(Object.keys(change))).not.toBe(link);
    expect(linkOf(link, entry)).not.toBe(link);
    expect(isFingerprint(fingerprint(link))).toBe(true);
  });
});

describe("an entry in words", () => {
  const site = (id: number) => `Site ${id}`;
  it("lists only what differs, with names for sites", () => {
    expect(changes({ siteId: 1, amount: "5", note: "" }, { siteId: 2, amount: "5", note: null }, site)).toEqual(["Site: Site 1 → Site 2"]);
    expect(changes(null, { active: true, sites: [1, 2] }, site)).toEqual(["Active: Yes", "Sites: Site 1, Site 2"]);
    expect(changes({ definition: { shape: "bar" } }, { definition: { shape: "line" } }, site)).toEqual(["Definition: Shape bar → Shape line"]);
  });
  it("names and links what it was about", () => {
    const payment = { action: "payment.approved", subjectType: "payment", subjectId: "1a2b3c4d-0000-4000-8000-000000000000", subjectName: "Supplier", siteId: 1 };
    expect(subjectText(payment)).toBe("Payment PAY-1A2B3C4D · Supplier");
    expect(subjectText({ ...payment, subjectType: "user", subjectId: "a1B2c3", subjectName: "Name" })).toBe("User · Name");
    expect(subjectText({ ...payment, subjectType: "list_item", subjectId: "4", subjectName: null })).toBe("List item 4");
    expect(subjectLink(payment)).toBe(`/payments/${payment.subjectId}`);
    expect(subjectLink({ ...payment, action: "payment.removed" })).toBeNull();
    expect(subjectLink({ action: "", subjectType: "daily_report", subjectId: "9", subjectName: "2027-01-02", siteId: 3 })).toBe("/reports/3/2027-01-02");
    expect(nameIn(null, { supplier: " ", name: "Kept" })).toBe("Kept");
  });
});

describe("the device", () => {
  it("is named from what the browser says", () => {
    const on = { android: "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1", edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0" };
    expect([on.android, on.iphone, on.edge, "curl/8", null].map(deviceName)).toEqual(["Chrome on Android", "Safari on iPhone", "Edge on Windows", "Unknown device", undefined]);
  });
});
