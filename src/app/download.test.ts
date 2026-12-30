import { describe,it,expect } from "vitest";
import { reportResponse } from "./download";
import { reportWorkbook } from "@/features/exports/report-workbook";
import { Refused } from "@/features/identity/domain/access";

const build=async()=>({filename:"ledger.xlsx",sheets:reportWorkbook({title:"Diesel Ledger",heading:"30-Dec-2026",rows:[[{value:"Site",type:String}],[{value:"Araku",type:String}]]})});
describe("binary report downloads",()=>{
  it("serves Excel and PDF as private attachments",async()=>{
    const xlsx=await reportResponse(new Request("https://msr.example/ledger/excel"),build);
    expect(xlsx.headers.get("content-type")).toContain("spreadsheetml");
    expect(Buffer.from(await xlsx.arrayBuffer()).subarray(0,2).toString()).toBe("PK");
    const pdf=await reportResponse(new Request("https://msr.example/ledger/excel?format=pdf"),build);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")).toContain('filename="ledger.pdf"');
    expect(pdf.headers.get("cache-control")).toBe("private, no-store");
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString()).toBe("%PDF-");
  });
  it("returns the same permission refusal for PDFs",async()=>{
    const response=await reportResponse(new Request("https://msr.example/ledger/excel?format=pdf"),async()=>{throw new Refused("Not allowed")});
    expect(response.status).toBe(403);
    expect(await response.text()).toBe("Not allowed");
  });
});
