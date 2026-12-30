import { exportPayments } from "@/features/payments/application/payments";
import { STATUS_LABEL } from "@/features/payments/domain/payment";
import type { Cell } from "@/features/operations/application/export";
import { db } from "@/infrastructure/db";
import { excelResponse } from "@/app/download";
import { requireUser } from "@/app/session";

export async function GET(request:Request){
  const {scope}=await requireUser(),q=new URL(request.url).searchParams;
  return excelResponse(async()=>{
    const payments=await exportPayments(db(),scope,{q:q.get("q")??"",site:q.get("site")??0,subcontract:(q.get("subcontract")??"") as "",status:(q.get("status")??"") as "",from:q.get("from")??"",to:q.get("to")??""});
    const t=(value:string):Cell=>({value,type:String});
    const rows:Cell[][]=[["Payment ID","Payment date","Supplier","Amount (INR)","Site","Subcontract","Purpose","Reference","Invoice","Status","Entered by","Submitted at (UTC)","Decision at (UTC)","Director","Director remarks"].map(value=>({value,type:String,fontWeight:"bold"}))];
    for(const p of payments)rows.push([t(p.id),t(p.date),t(p.supplier),p.amount?{value:Number(p.amount),type:Number}:null,t(p.site),t(p.subcontract??""),t(p.purpose),t(p.reference),t(p.invoice?.filename??""),t(STATUS_LABEL[p.status]),t(p.creator),t(p.submittedAt??""),t(p.decidedAt??""),t(p.decidedBy),t(p.directorRemarks)]);
    return {rows,filename:"daily-payments.xlsx"};
  });
}
