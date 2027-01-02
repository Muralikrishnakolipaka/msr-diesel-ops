import Link from "next/link";
import { z } from "zod";
import { notFound } from "next/navigation";
import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { Refused,type AccessScope } from "@/features/identity/domain/access";
import { getEditableIndent, indentSuppliers } from "@/features/records/application/records";
import { listSites } from "@/features/sites/application/sites";
import { indianToday } from "@/features/payments/domain/payment";
import { EditIndentForm } from "./edit-form";

import "../../indent-edit.css";

export const metadata={title:"Edit indent"};

async function loadItem(scope:AccessScope,id:string){
  try{return await getEditableIndent(db(),scope,id);}
  catch(e){
    if(e instanceof Refused||e instanceof z.ZodError)notFound();
    throw e;
  }
}

export default async function EditIndentPage({params}:{params:Promise<{id:string}>}){
  const {scope}=await requireUser();
  const item=await loadItem(scope,(await params).id);
  const [sites,suppliers]=await Promise.all([listSites(db(),scope),indentSuppliers(db(),scope)]);
  return <section className="records-module">
    <div className="phead"><h1>Edit indent</h1><Link className="button button--quiet" href="/indents?tab=records">Back to records</Link></div>
    <EditIndentForm key={`${item.id}-${item.revision}`} item={item} today={indianToday()} suppliers={suppliers}
      sites={sites.filter(s=>s.active||s.id===item.siteId).map(({id,name})=>({id,name}))}/>
  </section>;
}
