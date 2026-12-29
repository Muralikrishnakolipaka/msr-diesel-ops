import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { attachInvoice } from "@/features/payments/application/payments";
import { rowVersionInput } from "@/features/payments/application/input";
import { MAX_INVOICE_BYTES } from "@/features/payments/domain/payment";
import { validateInvoice } from "@/infrastructure/payment-invoice";
import { requireEnv } from "@/infrastructure/env";
import { db } from "@/infrastructure/db";
import { requireUser } from "@/app/session";
import { unexpected } from "@/app/unexpected";

const MAX_REQUEST=MAX_INVOICE_BYTES + 512*1024;
// Bound the body even when a client sends no Content-Length or bypasses nginx in dev.
async function boundedForm(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) throw new Refused("Choose an invoice.");
  if (Number(request.headers.get("content-length"))>MAX_REQUEST || !request.body) throw new Refused("Invoice must be at most 5 MB.");
  const reader=request.body.getReader(), chunks: Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.length;
      if (size>MAX_REQUEST) {await reader.cancel();throw new Refused("Invoice must be at most 5 MB.");}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try {return await new Response(bytes,{headers:{"Content-Type":request.headers.get("content-type")!}}).formData();}
  catch {throw new Refused("Invalid invoice upload.");}
}
export async function POST(request: Request) {
  try {
    // The non-Server-Action upload endpoint must enforce the same origin itself.
    if (request.headers.get("origin")!==new URL(requireEnv("BETTER_AUTH_URL")).origin) throw new Refused("Invalid upload origin.");
    const {scope}=await requireUser();
    if(!scope.permissions.has("payment.view")||!scope.permissions.has("payment.create"))throw new Refused();
    const form=await boundedForm(request);
    const input=rowVersionInput.parse({id:form.get("id"),version:Number(form.get("version"))});
    const file=form.get("invoice");
    if (!(file instanceof File) || file.size>MAX_INVOICE_BYTES || file.size===0) throw new Refused("Choose an invoice of at most 5 MB.");
    const result=await attachInvoice(db(),scope,input,await validateInvoice(file.name,new Uint8Array(await file.arrayBuffer())));
    return Response.json({value:result},{headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    if(error instanceof Refused||error instanceof z.ZodError)return Response.json({error:error instanceof Refused?error.message:"Check the invoice."},{status:400,headers:{"Cache-Control":"no-store"}});
    unstable_rethrow(error);
    return Response.json({error:unexpected(error)},{status:500,headers:{"Cache-Control":"no-store"}});
  }
}
