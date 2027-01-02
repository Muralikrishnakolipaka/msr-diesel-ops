import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { FileText, Download } from "lucide-react";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { getPayment } from "@/features/payments/application/payments";
import { money, subcontractLabel } from "@/features/payments/domain/payment";
import { db } from "@/infrastructure/db";
import { requireUser } from "@/app/session";
import { localTime, paymentCode, Status } from "../ui";
import { DirectorDecision } from "./decision";
import "../payments.css";

const actionLabel:Record<string,string>={draft_created:"Draft created",draft_saved:"Draft saved",invoice_attached:"Invoice attached",invoice_removed:"Invoice removed",submitted:"Submitted for approval",approved:"Approved",held:"Put on hold",clarification:"Clarification requested",correction_saved:"Corrections saved",resubmitted:"Resubmitted for approval",draft_discarded:"Draft discarded"};
const eventLabel=(e:{action:string;fromStatus:string|null})=>e.fromStatus==="approved"&&e.action==="held"?"Approval withdrawn, put on hold":e.fromStatus==="approved"&&e.action==="clarification"?"Approval withdrawn, clarification requested":actionLabel[e.action]??e.action;
const fields:Record<string,string>={supplier:"Supplier",amount:"Amount",siteId:"Site ID",subcontract:"Subcontract",purpose:"Purpose",reference:"Reference",invoiceId:"Invoice version ID"};
function changes(before:unknown,after:unknown){
  if(!before||!after||typeof before!=="object"||typeof after!=="object")return [];
  const a=before as Record<string,unknown>,b=after as Record<string,unknown>;
  const display=(key:string,value:unknown)=>key==="subcontract"&&typeof value==="string"?subcontractLabel(value):String(value??"—");
  return Object.entries(fields).filter(([key])=>a[key]!==b[key]).map(([key,label])=>({label,from:display(key,a[key]),to:display(key,b[key])}));
}
export default async function PaymentDetails({params}:{params:Promise<{id:string}>}){
  const {id}=await params,{scope}=await requireUser();
  let data;
  try{data=await getPayment(db(),scope,id);}
  catch(error){if(error instanceof Refused||error instanceof z.ZodError)notFound();throw error;}
  const {payment:p,events,invoices}=data;
  return <section className="pay-module">
    <Link href={p.canDecide?"/payments?tab=director":"/payments?tab=history"}>← Back to payments</Link>
    <header className="pay-page-head"><div><h1>{p.supplier||"Untitled draft"}</h1><p className="hint">{paymentCode(p.id)} · {p.date}</p></div><Status status={p.status}/></header>
    <div className="pay-detail-grid">
      <section className="card pay-detail"><h2>Invoice preview</h2>
        {p.invoice?<><div className="pay-file"><FileText size={18}/><span>{p.invoice.filename}</span></div>
          {p.invoice.contentType.startsWith("image/")?<Image className="pay-preview-image" src={`/payments/invoice/${p.invoice.id}`} width={800} height={800} unoptimized alt="Invoice preview"/>:<div className="pay-pdf"><FileText size={42}/><p>PDF invoice</p><p className="hint">Open in your browser&apos;s PDF viewer or download a copy.</p></div>}
          <div className="pay-links"><a className="button" href={`/payments/invoice/${p.invoice.id}`} target="_blank" rel="noopener noreferrer">Open invoice</a><a className="button button--quiet" href={`/payments/invoice/${p.invoice.id}?download=1`}><Download size={16}/> Download</a></div>
        </>:<p className="hint">No invoice attached.</p>}
        {invoices.some(i=>i.id!==p.invoice?.id)&&<details className="more"><summary>Previous invoice versions</summary><ul className="pay-versions">{invoices.filter(i=>i.id!==p.invoice?.id).map(i=><li key={i.id}><a href={`/payments/invoice/${i.id}`} target="_blank" rel="noopener noreferrer">Version {i.revision} · {i.filename}</a><small>{localTime(i.createdAt)}</small></li>)}</ul></details>}
      </section>
      <section className="card pay-detail"><h2>Payment details</h2><strong className="pay-detail-amount">{money(p.amount||null)}</strong><dl className="pay-card-data"><div><dt>Site</dt><dd>{p.site||"—"}</dd></div><div><dt>Subcontract</dt><dd>{subcontractLabel(p.subcontract)}</dd></div><div><dt>Payment date</dt><dd>{p.date}</dd></div><div><dt>Reference</dt><dd>{p.reference||"—"}</dd></div><div><dt>Entered by</dt><dd>{p.creator}</dd></div><div className="pay-wide"><dt>Purpose</dt><dd>{p.purpose||"—"}</dd></div><div><dt>Submitted</dt><dd>{localTime(p.submittedAt)}</dd></div><div><dt>Decision</dt><dd>{localTime(p.decidedAt)}{p.decidedBy?` · ${p.decidedBy}`:""}</dd></div></dl>
        {p.directorRemarks&&<div className="pay-note pay-note--blue"><strong>Director remarks</strong><p>{p.directorRemarks}</p></div>}
        {p.canDecide&&<DirectorDecision id={p.id} version={p.version}/>}
        {p.canEdit&&<Link className="button" href={`/payments?tab=entry&edit=${p.id}`}>{p.status==="clarification"?"Respond to clarification":"Edit draft"}</Link>}
        {p.status==="approved"&&<p className="pay-note pay-note--good">Approved · this payment is locked.</p>}
        {p.canReopen&&<DirectorDecision id={p.id} version={p.version} approved/>}
      </section>
    </div>
    <section className="card pay-detail"><h2>Approval history</h2>{events.length===0?<p className="hint">No history yet.</p>:<ol className="pay-timeline">{events.map(e=><li key={e.id}><strong>{eventLabel(e)} · {e.actorName}</strong><small>{localTime(e.createdAt)}</small>{e.remark&&<p>{e.remark}</p>}{changes(e.before,e.after).map(c=><p className="hint" key={c.label}>{c.label}: {c.from} → {c.to}</p>)}</li>)}</ol>}</section>
  </section>;
}
