import { describe, expect, it } from "vitest";
import writeExcelFile from "write-excel-file/node";
import readExcelFile from "read-excel-file/node";
import { paymentWorkbook } from "./payment-export";
import type { PaymentView } from "./payments";

const payment = (date:string,supplier:string):PaymentView => ({
  id:"private-payment-id",version:1,invoice:null,batchId:"batch",date,siteId:1,site:"Araku",subcontract:"MSR",
  supplier,amount:"210200.50",purpose:"Hydraulic oil",reference:"INV-01",status:"approved",
  directorRemarks:"OK",creator:"Accountant",submittedAt:"2026-10-31T10:00:00.000Z",decidedAt:"2026-10-31T11:00:00.000Z",
  decidedBy:"Director",canEdit:false,canDecide:false,
});

describe("payment proposal Excel export",()=>{
  it("writes actual Excel workbooks with a date heading for each payment day",async()=>{
    const sheets=paymentWorkbook([payment("2026-10-31","Supplier A"),payment("2026-10-30","Supplier B")]);
    const buffer=await writeExcelFile(sheets).toBuffer();
    const parsed=await readExcelFile(Buffer.from(buffer));
    expect(parsed.map(s=>s.sheet)).toEqual(["31-Oct-2026","30-Oct-2026"]);
    for(const sheet of parsed){
      const rows=sheet.data;
      expect(rows.slice(0,3).map(r=>r[0])).toEqual(["M.S.R. Projects & Minerals (P) Ltd.","HO, Hyderabad","Payment Proposal Sheet "+sheet.sheet]);
      expect(rows[3]).toEqual(["Supplier","Amount (INR)","Site","Subcontract","Purpose","Reference","Invoice","Status","Entered by","Submitted at (UTC)","Decision at (UTC)","Director","Director remarks"]);
      expect(rows[4][1]).toBe(210200.50);
      expect(JSON.stringify(rows)).not.toContain("private-payment-id");
    }
    expect(parsed[0].data[4][0]).toBe("Supplier A");
    expect(parsed[1].data[4][0]).toBe("Supplier B");
    expect(sheets[0]).toMatchObject({stickyRowsCount:4,showGridLines:false,columns:expect.arrayContaining([{width:50}]),data:expect.arrayContaining([expect.arrayContaining([expect.objectContaining({columnSpan:13,backgroundColor:"#C4D7EB",align:"center"})])])});
  });
  it("uses the requested date even when there are no payments",async()=>{
    const [sheet]=await readExcelFile(Buffer.from(await writeExcelFile(paymentWorkbook([],"2026-10-31","2026-10-31")).toBuffer()));
    expect(sheet.data[2][0]).toBe("Payment Proposal Sheet 31-Oct-2026");
  });
});
