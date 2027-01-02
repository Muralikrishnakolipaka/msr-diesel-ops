import { describe, expect, it } from "vitest";
import { reportWorkbook, rangeHeading, indianCurrencyFormat } from "./report-workbook";
import { pdfDefinition, renderReportPdf } from "./report-pdf";
import { writeFileSync } from "node:fs";
import { paymentWorkbook } from "@/features/payments/application/payment-export";
import type { PaymentView } from "@/features/payments/application/payments";

const fixture=(date:string,amount:string,supplier:string)=>({date,amount,supplier,site:"Araku",subcontract:"MSR",purpose:"Hydraulic oil",reference:"INV-1",status:"approved",creator:"Murali",decidedBy:"Director",directorRemarks:"Approved",invoice:null}) as PaymentView;
describe("shared Excel and PDF report format",()=>{
  it("formats date ranges and actual Indian lakh/crore groups",()=>{
    expect(rangeHeading("2026-12-29","2026-12-30")).toBe("29-Dec-2026 to 30-Dec-2026");
    expect(indianCurrencyFormat(210200)).toBe("#0\\,00\\,000.00");
  });
  it("generates an actual PDF with repeated headers, Indian scripts and numeric totals",async()=>{
    const payments=[fixture("2026-12-30","210200.50","Araku"),{...fixture("2026-12-30","26400.25","తెలుగు हिंदी"),subcontract:"Rockteck" as const}];
    const sheets=paymentWorkbook(payments,"2026-12-30","2026-12-30");
    const definition=pdfDefinition(sheets);
    expect(definition.pageSize).toBe("A4");
    expect(definition.content).toMatchObject([{table:{headerRows:4,body:expect.any(Array)}}]);
    const document = JSON.stringify(definition.content);
    expect(document).toContain("Amount (₹)");
    expect(document).toContain('"text":"N/A"');
    expect(document).toContain('"text":"Rocktec"');
    expect(document).not.toContain('"text":"Rockteck"');
    expect(document).toContain("Entered By: Murali");
    expect(document).toContain("Approved By: Director");
    expect(document).toContain("2,36,600.75");
    expect(document).not.toContain("Director remarks");
    const bytes=await renderReportPdf(sheets);
    expect(bytes.subarray(0,5).toString()).toBe("%PDF-");
    expect(bytes.toString("latin1")).toContain("%%EOF");
    if(process.env.MSR_PDF_SMOKE_FILE)writeFileSync(process.env.MSR_PDF_SMOKE_FILE,bytes);
  });
  it("creates a paginated PDF for a long generic export including all columns and rows",async()=>{
    const headers=["Date","Site","Supplier","Amount (₹)"].map(value=>({value,type:String}));
    const rows=Array.from({length:140},(_,i)=>[{value:"2026-12-30",type:String},{value:"Araku",type:String},{value:`Supplier ${i+1}`,type:String},{value:1000+i,type:Number}]);
    const sheets=reportWorkbook({title:"Service Report",heading:"30-Dec-2026",rows:[headers,...rows]});
    const def=pdfDefinition(sheets);
    expect(def.content).toMatchObject([{table:{headerRows:4,body:expect.any(Array)}}]);
    const buffer=await renderReportPdf(sheets);
    expect(buffer.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
  });
});
