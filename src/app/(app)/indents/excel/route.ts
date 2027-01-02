import { reportResponse } from "@/app/download";
import { reportWorkbook, rangeHeading } from "@/features/exports/report-workbook";
import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { listIndents } from "@/features/records/application/records";
import { uomLabel } from "@/features/records/domain/indent";
import { subcontractLabel } from "@/features/payments/domain/payment";
import type { Cell } from "@/features/operations/application/export";
export async function GET(request:Request){const {scope}=await requireUser();return reportResponse(request,async()=>{
  const {rows,filters}=await listIndents(db(),scope,Object.fromEntries(new URL(request.url).searchParams),true);
  const t=(value:string):Cell=>({value,type:String});
  const result={filename:"indent-records.xlsx",rows:[["S.No.","Request date","Site","Subcontractor","Description","UOM","Quantity","Requested supplier","Purchase supplier","Status","Purchase date","Requested by","Confirmed by"].map(value=>({value,type:String,fontWeight:"bold" as const})),...rows.map((r,i)=>[{value:i+1,type:Number},t(r.requestDate),t(r.site),t(subcontractLabel(r.subcontract,"Not set")),t(r.description),t(uomLabel(r.uom)),{value:Number(r.quantity),type:Number},t(r.requestSupplier),t(r.purchaseSupplier??""),t(r.purchaseDate?"Purchased":"Requested"),t(r.purchaseDate??""),t(r.createdByName),t(r.confirmedByName??"")])]};
  return {filename:result.filename,sheets:reportWorkbook({title:"Indent Records",heading:rangeHeading(filters.from,filters.to),rows:result.rows})};
});}
