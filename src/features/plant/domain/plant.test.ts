import { describe, expect, it } from "vitest";
import { dueDocuments } from "./expiry";
import { fingerprint, parseCsv, readDate, readRegister } from "./register";

const head = ["S.No", "Machine Type", "Make / Manufacturer", "Model Number/\nSpec/Description", "S. N/Reg. No", "Site", "Yom", "Insurance", "Tax"];

describe("plant register", () => {
  it("reads the dates the sheet really uses", () => {
    expect(readDate(46023).date).toBe("2026-01-01");
    expect(readDate("05-03-2027").date).toBe("2027-03-05");
    expect(readDate("NA")).toEqual({ date: null });
    expect(readDate("LTT").lifetime).toBe(true);
    expect(readDate("31-06-2026").problem).toContain("not a date");
    expect(readDate(12).problem).toBeDefined();
  });

  it("finds the columns below the title rows and names what is wrong", () => {
    const rows = readRegister([
      ["Company"],
      head,
      [1, "Tipper", "Maker", "M1", "TEST-01", "Site A", 2020, 46023, "LTT"],
      [2, "Tipper", "Maker", "M1", "test 01", "Nowhere", "x", "31-06-2026", "NA"],
      [3, "", "", "", "", "", "", "", ""],
      [4, "DG", "Maker", "D1", "New", "Site A", 2021, null, null],
    ])!;
    expect(rows.map((r) => r.row)).toEqual([3, 4, 6]);
    expect(rows[0]).toMatchObject({ year: 2020, taxLifetime: true, dates: { insuranceOn: "2026-01-01" } });
    expect(rows[1].problems).toHaveLength(3);
    expect(rows[2].problems).toEqual(["No serial or registration number."]);
  });

  it("gives up on a sheet without a header, and matches the same machine typed differently", () => {
    expect(readRegister([["just", "notes"]])).toBeNull();
    const machine = { type: "DG", make: "A", model: "B", registration: "X-1", chassis: "", engine: "", year: null };
    expect(fingerprint(machine)).toBe(fingerprint({ ...machine, registration: "x 1" }));
  });

  it("reads quoted CSV", () => {
    expect(parseCsv('a,"b,""c""\nd",e\r\nf,,\n')).toEqual([["a", 'b,"c"\nd', "e"], ["f", "", ""]]);
  });

  it("lists expired and soon-due documents, soonest first", () => {
    const due = dueDocuments({ insuranceOn: "2027-01-10", taxOn: "2026-12-01", permitOn: "2027-06-01", fitnessOn: null }, "2026-12-25", "2027-01-24");
    expect(due.map((d) => [d.document, d.expired])).toEqual([["Tax", true], ["Insurance", false]]);
  });
});
