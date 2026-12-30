import { exportPayments } from "@/features/payments/application/payments";
import { paymentWorkbook } from "@/features/payments/application/payment-export";
import { db } from "@/infrastructure/db";
import { reportResponse } from "@/app/download";
import { requireUser } from "@/app/session";

export async function GET(request:Request){
  const {scope}=await requireUser(),q=new URL(request.url).searchParams;
  return reportResponse(request,async()=>{
    const payments=await exportPayments(db(),scope,{q:q.get("q")??"",site:q.get("site")??0,subcontract:(q.get("subcontract")??"") as "",status:(q.get("status")??"") as "",from:q.get("from")??"",to:q.get("to")??""});
    return {sheets:paymentWorkbook(payments,q.get("from")??"",q.get("to")??""),filename:"daily-payments.xlsx"};
  });
}
