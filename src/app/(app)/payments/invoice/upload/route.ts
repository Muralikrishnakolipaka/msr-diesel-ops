import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { createService } from "@/features/records/application/records";
import { attachInvoice } from "@/features/payments/application/payments";
import { rowVersionInput } from "@/features/payments/application/input";
import { MAX_INVOICE_BYTES } from "@/features/payments/domain/payment";
import { validateInvoice } from "@/infrastructure/payment-invoice";
import { requireEnv } from "@/infrastructure/env";
import { db } from "@/infrastructure/db";
import { requireUser } from "@/app/session";
import { unexpected } from "@/app/unexpected";

import { boundedForm } from "@/infrastructure/invoice-upload";
export async function POST(request: Request) {
  try {
    // The non-Server-Action upload endpoint must enforce the same origin itself.
    if (request.headers.get("origin")!==new URL(requireEnv("BETTER_AUTH_URL")).origin) throw new Refused("Invalid upload origin.");
    const {scope}=await requireUser();
    const paymentAllowed=scope.permissions.has("payment.view")&&scope.permissions.has("payment.create");
    const serviceAllowed=scope.permissions.has("service.view")&&scope.permissions.has("service.create");
    if(!paymentAllowed&&!serviceAllowed)throw new Refused();
    const form=await boundedForm(request);
    const kind=form.get("kind"),isService=kind==="service";
    if((kind!==null&&!isService)|| (isService?!serviceAllowed:!paymentAllowed))throw new Refused();
    const file=form.get("invoice");
    if (!(file instanceof File) || file.size>MAX_INVOICE_BYTES || file.size===0) throw new Refused("Choose an invoice of at most 5 MB.");
    const invoice=await validateInvoice(file.name,new Uint8Array(await file.arrayBuffer()));
    // Reuse the existing narrowly sized reverse-proxy upload endpoint, without a
    // server reconfiguration or a general increase in upload size.
    const result=isService
      ? await createService(db(),scope,Object.fromEntries(form.entries()),invoice)
      : await attachInvoice(db(),scope,rowVersionInput.parse({id:form.get("id"),version:Number(form.get("version"))}),invoice);
    return Response.json({value:result},{headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    if(error instanceof z.ZodError)return Response.json({error:error.issues[0]?.message??"Check the form."},{status:400,headers:{"Cache-Control":"no-store"}});
    if(error instanceof Refused)return Response.json({error:error.message},{status:400,headers:{"Cache-Control":"no-store"}});
    unstable_rethrow(error);
    return Response.json({error:unexpected(error)},{status:500,headers:{"Cache-Control":"no-store"}});
  }
}
