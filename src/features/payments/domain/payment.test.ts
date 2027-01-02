import { describe, expect, it } from "vitest";
import { decidable, decisionError, editable, indianToday, isBusinessDate, money, rupees, submissionError, subcontractLabel, SUBCONTRACTS, toPaise, totalAmounts } from "./payment";

describe("payment rules",()=>{
  it("adds money exactly in paise, even at the largest accepted amount",()=>{
    expect(toPaise("12.01")).toBe(BigInt(1201));
    expect(toPaise("999999999999.99")).toBe(BigInt("99999999999999"));
    expect(totalAmounts(["0.10","0.20","999999999999.99"])).toBe("1000000000000.29");
    expect(rupees(BigInt(1))).toBe("0.01");
    expect(money("70050.00")).toBe("₹70,050.00");
  });
  it("accepts correctly formatted Indian and international amounts without rounding",()=>{
    expect(toPaise("2,10,200")).toBe(BigInt(21020000));
    expect(toPaise("26,400")).toBe(BigInt(2640000));
    expect(toPaise("210,200.75")).toBe(BigInt(21020075));
    expect(toPaise(" 9,99,99,99,99,999.99 ")).toBe(BigInt("99999999999999"));
    expect(totalAmounts(["2,10,200","26,400"])).toBe("236600.00");
    expect(money(totalAmounts(["2,10,200","26,400"]))).toBe("₹2,36,600.00");
    expect(submissionError({supplier:"Sample",amount:"2,10,200",siteId:1,subcontract:"MSR" as const,purpose:"Parts"})).toBeNull();
  });
  it.each(["","-1","1.234","1e3","Infinity","2,1,200","12,34","1,234,56","1,,000","01,000","1,000.123","1,000,000,000,000","1000000000000","₹1,000","foo"])("rejects invalid amounts: %s",v=>expect(toPaise(v)).toBeNull());
  it("requires nonzero amount, assigned site, supplier, and purpose on submission, but no invoice",()=>{
    const ready={supplier:"Sample supply",amount:"1.20",siteId:1,subcontract:"MSR" as const,purpose:"Parts"};
    expect(submissionError(ready)).toBeNull();
    for(const row of [{supplier:" "},{amount:"0.00"},{siteId:null},{subcontract:null},{purpose:""}])expect(submissionError({...ready,...row})).not.toBeNull();
  });
  it("uses display labels without changing stored subcontract values or treating missing as direct",()=>{
    expect(SUBCONTRACTS.map(value=>subcontractLabel(value))).toEqual(["SMR","Rocktec","Balaji","N/A"]);
    expect(subcontractLabel(null)).toBe("—");
    expect(subcontractLabel(null,"")).toBe("");
    expect(subcontractLabel("MSR")).toBe("N/A");
    expect(subcontractLabel("Rockteck")).toBe("Rocktec");
    for(const subcontract of SUBCONTRACTS) expect(submissionError({supplier:"Sample",amount:"1.20",siteId:1,subcontract,purpose:"Parts"})).toBeNull();
  });
  it("permits only drafts and clarification corrections to be edited",()=>{
    expect(editable("draft")).toBe(true);expect(editable("clarification")).toBe(true);
    expect(editable("approved")).toBe(false);expect(editable("pending")).toBe(false);expect(editable("held")).toBe(false);
  });
  it("requires Hold and Clarification remarks, also to withdraw an approval",()=>{
    expect(decidable("held")).toBe(true);
    expect(decisionError("pending","approved","")).toBeNull();
    expect(decisionError("pending","held"," ")).toContain("remarks");
    expect(decisionError("pending","clarification","")).toContain("remarks");
    expect(decisionError("held","clarification","Check document")).toBeNull();
    expect(decisionError("approved","held","Wrong bill")).toBeNull();
    expect(decisionError("approved","clarification"," ")).toContain("remarks");
    expect(decisionError("approved","approved","")).toContain("already");
    expect(decisionError("draft","held","Note")).not.toBeNull();
    expect(decisionError("clarification","approved","")).not.toBeNull();
  });
  it("validates dates and produces an IST date",()=>{
    expect(isBusinessDate("2026-02-30")).toBe(false);
    expect(isBusinessDate("2026-12-29")).toBe(true);
    expect(isBusinessDate(indianToday())).toBe(true);
  });
});
