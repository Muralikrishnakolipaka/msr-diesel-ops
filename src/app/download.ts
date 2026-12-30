import writeExcelFile from "write-excel-file/node";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import type { ReportSheet } from "@/features/exports/report-workbook";
import { renderReportPdf } from "@/features/exports/report-pdf";
import { unexpected } from "./unexpected";

/** Both formats use the same permission-checked export data and audit event. */
export async function reportResponse(request:Request,build:()=>Promise<{sheets:ReportSheet[];filename:string}>) {
  try {
    const {sheets,filename}=await build();
    const pdf=new URL(request.url).searchParams.get("format")==="pdf";
    if(pdf&&sheets.reduce((total,s)=>total+s.data.length*(s.columns?.length??1),0)>200000)
      throw new Refused("This PDF is too large. Narrow the dates or site, or download Excel.");
    const file=pdf?await renderReportPdf(sheets):await writeExcelFile(sheets).toBuffer();
    const name=(pdf?filename.replace(/\.xlsx$/i,".pdf"):filename).replace(/[^A-Za-z0-9._-]/g,"-");
    return new Response(new Uint8Array(file),{
      headers:{
        "Content-Type":pdf?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":`attachment; filename="${name}"`,
        "Cache-Control":"private, no-store",
      },
    });
  }catch(error){
    if(error instanceof Refused)return new Response(error.message,{status:403});
    if(error instanceof z.ZodError)return new Response(error.issues[0]?.message??"Check the request.",{status:400});
    unstable_rethrow(error);
    return new Response(unexpected(error),{status:500});
  }
}
