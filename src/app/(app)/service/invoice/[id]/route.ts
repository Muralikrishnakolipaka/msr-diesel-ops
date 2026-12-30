import { z } from "zod";
import { unstable_rethrow } from "next/navigation";
import { Refused } from "@/features/identity/domain/access";
import { getServiceInvoice } from "@/features/records/application/records";
import { db } from "@/infrastructure/db";
import { requireUser } from "@/app/session";
import { unexpected } from "@/app/unexpected";

export async function GET(request: Request,{params}: {params:Promise<{id:string}>}) {
  try {
    const {scope}=await requireUser(),{id}=await params;
    const invoice=await getServiceInvoice(db(),scope,id);
    // Browser native viewer in a new tab, no document framing or executable content.
    const attachment=new URL(request.url).searchParams.get("download")==="1";
    const filename=invoice.filename.replace(/[^A-Za-z0-9._-]/g,"-") || "invoice";
    return new Response(invoice.bytes,{headers:{
      "Content-Type":invoice.contentType,
      "Content-Length":String(invoice.size),
      "Content-Disposition":`${attachment?"attachment":"inline"}; filename="${filename}"`,
      "Cache-Control":"private, no-store",
      "X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"default-src 'none'; sandbox; frame-ancestors 'none'; object-src 'none'",
      "Cross-Origin-Resource-Policy":"same-origin",
    }});
  }catch(error){
    if(error instanceof Refused || error instanceof z.ZodError)return new Response("Invoice not available.",{status:404,headers:{"Cache-Control":"no-store"}});
    unstable_rethrow(error);
    return new Response(unexpected(error),{status:500,headers:{"Cache-Control":"no-store"}});
  }
}
