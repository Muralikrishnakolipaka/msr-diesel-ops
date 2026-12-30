import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { listSites } from "@/features/sites/application/sites";
import { directorAccess, getPayment, listPayments, notifications } from "@/features/payments/application/payments";
import { indianToday } from "@/features/payments/domain/payment";
import { db } from "@/infrastructure/db";
import { requireUser } from "@/app/session";
import { PaymentEntry } from "./entry";
import { PaymentList } from "./ui";
import { PaymentNotifications } from "./notifications";
import "./payments.css";

export const metadata:Metadata={title:"Daily Payments"};
const one=(v:string|string[]|undefined)=>typeof v==="string"?v:undefined;
export default async function Payments({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const {scope}=await requireUser();
  if(!scope.permissions.has("payment.view"))return <h1>Not available to your role</h1>;
  const params=await searchParams,canCreate=scope.permissions.has("payment.create"),director=directorAccess(scope);
  const requested=one(params.tab);
  const tab=requested==="history"?"history":requested==="director"&&director?"director":requested==="entry"&&canCreate?"entry":director?"director":canCreate?"entry":"history";
  const [sites,notice]=await Promise.all([listSites(db(),scope),notifications(db(),scope)]);
  const today=indianToday();
  let data: { editing: Awaited<ReturnType<typeof getPayment>>["payment"] | null } | { list: Awaited<ReturnType<typeof listPayments>> } | { error: string | undefined };
  try{
    if(tab==="entry"){
      const edit=one(params.edit);
      const editing=edit?(await getPayment(db(),scope,edit)).payment:null;
      if(editing&&!editing.canEdit)throw new Refused("This payment is read-only or outside your editing access.");
      data={editing};
    }else{
      const list=await listPayments(db(),scope,{q:one(params.q)??"",site:one(params.site)??0,status:(one(params.status)??"") as "",sort:(one(params.sort)??"") as "",from:one(params.from)??(tab==="history"?today:""),to:one(params.to)??(tab==="history"?today:""),page:one(params.page)??1},tab==="director");
      data={list};
    }
  }catch(error){
    if(!(error instanceof Refused)&&!(error instanceof z.ZodError))throw error;
    data={error:error instanceof z.ZodError?error.issues[0]?.message:error.message};
  }
  return <section className="pay-module">
    <header className="pay-page-head"><div><h1>{tab==="director"?"Director Approval":tab==="history"?"Payment History":"Daily Payments"}</h1><p className="hint">{tab==="director"?"Review submitted payments across your assigned sites.":tab==="history"?"Track payments, invoices and approval decisions.":"Enter and submit site payments for Director approval."}</p></div><PaymentNotifications {...notice}/></header>
    <nav className="pay-tabs" aria-label="Daily Payments">{canCreate&&<Link href="/payments?tab=entry" aria-current={tab==="entry"?"page":undefined}>Payment Entry</Link>}{director&&<Link href="/payments?tab=director" aria-current={tab==="director"?"page":undefined}>Director Approval</Link>}<Link href="/payments?tab=history" aria-current={tab==="history"?"page":undefined}>Payment History</Link></nav>
    { "error" in data ? <div className="card"><p role="alert" className="form__error">{data.error}</p><Link href={`/payments?tab=${tab}`} className="button button--quiet">Reset view</Link></div> : "editing" in data ? <PaymentEntry key={data.editing?.id??"new"} sites={sites.filter(s=>s.active).map(({id,name})=>({id,name}))} initialDate={data.editing?.date??today} batchId={data.editing?.batchId??randomUUID()} firstId={randomUUID()} editing={data.editing}/> : <PaymentList list={data.list} sites={sites.map(({id,name})=>({id,name}))} queue={tab==="director"} canExport={scope.permissions.has("payment.export")}/>}
  </section>;
}
