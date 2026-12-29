import { describe, expect, it } from "vitest";
import { decidable, decisionError, editable, indianToday, isBusinessDate, money, rupees, submissionError, toPaise, totalAmounts } from "./payment";

describe("payment rules",()=>{
  it("adds money exactly in paise, even at the largest accepted amount",()=>{
    expect(toPaise("12.01")).toBe(BigInt(1201));
    expect(toPaise("999999999999.99")).toBe(BigInt("99999999999999"));
    expect(totalAmounts(["0.10","0.20","999999999999.99"])).toBe("1000000000000.29");
    expect(rupees(BigInt(1))).toBe("0.01");
    expect(money("70050.00")).toBe("₹70,050.00");
  });
  it.each(["","-1","1.234","1e3","Infinity","1,234","1000000000000","foo"])("rejects invalid amounts: %s",v=>expect(toPaise(v)).toBeNull());
  it("requires nonzero amount, assigned site, supplier, purpose and invoice on submission",()=>{
    const ready={supplier:"Sample supply",amount:"1.20",siteId:1,purpose:"Parts",invoice:true};
    expect(submissionError(ready)).toBeNull();
    for(const row of [{supplier:" "},{amount:"0.00"},{siteId:null},{purpose:""},{invoice:false}])expect(submissionError({...ready,...row})).not.toBeNull();
  });
  it("permits only drafts and clarification corrections to be edited",()=>{
    expect(editable("draft")).toBe(true);expect(editable("clarification")).toBe(true);
    expect(editable("approved")).toBe(false);expect(editable("pending")).toBe(false);expect(editable("held")).toBe(false);
  });
  it("requires Hold and Clarification remarks and refuses decisions on approved records",()=>{
    expect(decidable("held")).toBe(true);
    expect(decisionError("pending","approved","")).toBeNull();
    expect(decisionError("pending","held"," ")).toContain("remarks");
    expect(decisionError("pending","clarification","")).toContain("remarks");
    expect(decisionError("held","clarification","Check document")).toBeNull();
    expect(decisionError("approved","held","Note")).not.toBeNull();
  });
  it("validates dates and produces an IST date",()=>{
    expect(isBusinessDate("2026-02-30")).toBe(false);
    expect(isBusinessDate("2026-12-29")).toBe(true);
    expect(isBusinessDate(indianToday())).toBe(true);
  });
});
