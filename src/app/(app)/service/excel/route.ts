import { reportResponse } from "@/app/download";
import { reportWorkbook, rangeHeading } from "@/features/exports/report-workbook";
import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { listServices } from "@/features/records/application/records";
import type { Cell } from "@/features/operations/application/export";
export async function GET(request:Request){const {scope}=await requireUser();return reportResponse(request,async()=>{
  const {rows,filters}=await listServices(db(),scope,Object.fromEntries(new URL(request.url).searchParams),true);
  const t=(value:string):Cell=>({value,type:String});
  const result={filename:"service-records.xlsx",rows:[["S.No.","Date","Site","Machine type","Vehicle no.","Machine name","Service reading","Unit","Invoice","Recorded by"].map(value=>({value,type:String,fontWeight:"bold" as const})),...rows.map((r,i)=>[{value:i+1,type:Number},t(r.serviceDate),t(r.site),t(r.machineType),t(r.registration),t(r.vehicleName),{value:Number(r.reading),type:Number},t(r.meterUnit==="hours"?"Hours":"KM"),t(r.filename),t(r.createdByName)])]};
  return {filename:result.filename,sheets:reportWorkbook({title:"Service Report",heading:rangeHeading(filters.from,filters.to),rows:result.rows})};
});}
