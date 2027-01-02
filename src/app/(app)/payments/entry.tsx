"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Plus } from "lucide-react";
import type { PaymentVersion, PaymentView } from "@/features/payments/application/payments";
import { MAX_BATCH_ROWS, MAX_INVOICE_BYTES, money, submissionError, totalAmounts, SUBCONTRACTS, subcontractLabel, type Subcontract } from "@/features/payments/domain/payment";
import { discard, removePaymentInvoice, savePaymentDrafts, submitPaymentRows } from "./actions";

import { InvoicePicker, InvoicePreview } from "@/components/app/invoice-picker";

type Row={id:string;version:number|null;siteId:number|null;subcontract:Subcontract|null;supplier:string;amount:string;purpose:string;reference:string;invoice:PaymentVersion["invoice"];file:File|null};
type Site={id:number;name:string};
const blank=(id:string):Row=>({id,version:null,siteId:null,subcontract:null,supplier:"",amount:"",purpose:"",reference:"",invoice:null,file:null});
const uuid=()=>{
  if(typeof crypto.randomUUID==="function")return crypto.randomUUID();
  const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;
  const h=Array.from(b,v=>v.toString(16).padStart(2,"0")).join("");
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
};
const fromPayment=(p:PaymentView):Row=>({...blank(p.id),version:p.version,siteId:p.siteId,subcontract:p.subcontract,supplier:p.supplier,amount:p.amount,purpose:p.purpose,reference:p.reference,invoice:p.invoice});

export function PaymentEntry({sites,initialDate,batchId,firstId,editing}:{sites:Site[];initialDate:string;batchId:string;firstId:string;editing:PaymentView|null}) {
  const router=useRouter();
  const [batch]=useState(batchId),[date,setDate]=useState(initialDate),[rows,setRows]=useState<Row[]>(editing?[fromPayment(editing)]:[blank(firstId)]);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[response,setResponse]=useState("");
  const clarification=editing?.status==="clarification";
  const [dateLocked,setDateLocked]=useState(!!editing);
  const change=(id:string,patch:Partial<Row>)=>setRows(old=>old.map(r=>r.id===id?{...r,...patch}:r));
  function selectFile(id:string,file:File|undefined) {
    if(!file)return;
    if(file.size>MAX_INVOICE_BYTES||!file.size||!["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type)){
      setError("Choose a JPEG, PNG, WebP or PDF up to 5 MB.");return;
    }
    change(id,{file});setError("");
  }
  async function remove(row:Row) {
    if(busy||clarification)return;
    if(row.version!==null){
      if(!window.confirm("Discard this saved draft? Its history will be retained."))return;
      setBusy(true);
      try{
        const result=await discard({id:row.id,version:row.version});
        if(result.error){setError(result.error);return;}
        if(editing){router.push("/payments?tab=history");router.refresh();return;}
      }catch{setError("Could not discard the draft. Reopen Payment History to check its status.");return;}
      finally{setBusy(false);}
    }
    setRows(old=>old.length===1?[blank(uuid())]:old.filter(r=>r.id!==row.id));
  }
  async function clearSaved(row:Row){
    if(!row.version||busy||!window.confirm("Remove this invoice? Previous versions remain in history."))return;
    setBusy(true);try{const result=await removePaymentInvoice({id:row.id,version:row.version});if(result.value)change(row.id,result.value);else setError(result.error??"Unable to remove invoice.");}catch{setError("Unable to remove invoice. Reopen Payment History.");}finally{setBusy(false);}
  }
  async function save(submit:boolean){
    if(busy)return;
    setError("");setMessage("");
    if(!date){setError("Choose a payment date.");return;}
    if(submit){
      for(const [i,r] of rows.entries()){
        const issue=submissionError({...r,invoice:!!(r.file||r.invoice)});
        if(issue){setError(`Payment ${i+1}: ${issue}`);return;}
      }
      if(clarification&&!response.trim()){setError("Enter your response to the Director.");return;}
    }
    setBusy(true);
    try{
      // Save metadata first, then each file independently. A failed upload leaves recoverable drafts.
      const result=await savePaymentDrafts({batchId:batch,date,rows:rows.map(({id,version,siteId,subcontract,supplier,amount,purpose,reference})=>({id,version,siteId,subcontract,supplier,amount,purpose,reference}))});
      if(result.error||!result.value){setError(result.error??"Unable to save payments.");return;}
      setDateLocked(true);
      let current=rows.map(r=>({...r,...result.value.find(v=>v.id===r.id)!}));
      setRows(current);
      for(const r of current){
        if(!r.file)continue;
        const file=new FormData();file.set("id",r.id);file.set("version",String(r.version));file.set("invoice",r.file);
        const res=await fetch("/payments/invoice/upload",{method:"POST",body:file,credentials:"same-origin"});
        const data=await res.json().catch(()=>({error:"Upload failed. Your payment details were saved; retry the invoice."})) as {value?:PaymentVersion;error?:string};
        if(!res.ok||!data.value){setError(data.error??"Invoice upload failed. Your payment details were saved; retry the invoice.");return;}
        current=current.map(x=>x.id===r.id?{...x,...data.value!,file:null}:x);setRows(current);
      }
      if(!submit){setMessage(clarification?"Corrections saved. Resubmit when ready.":"Drafts saved. You can reopen them in Payment History.");return;}
      const submitted=await submitPaymentRows({rows:current.map(r=>({id:r.id,version:r.version!})),response});
      if(submitted.error){setError(submitted.error);return;}
      router.push(`/payments?tab=history&from=${date}&to=${date}`);router.refresh();
    }catch{setError("The connection was interrupted. Check Payment History before retrying; saved drafts and invoice versions are retained.");}
    finally{setBusy(false);}
  }
  return <div className="pay-entry">
    {clarification&&<div className="pay-note pay-note--blue"><strong>Director requested clarification</strong><p>{editing.directorRemarks}</p></div>}
    <section className="card pay-panel">
      <div className="pay-panel-head"><div><h2>{editing?clarification?"Correct payment":"Edit draft":"Payment entries"}</h2><p className="hint">One invoice per payment. Submit all rows together.</p></div>
        <label className="pay-date"><span>Payment date</span><input type="date" value={date} disabled={busy||dateLocked} onChange={e=>setDate(e.target.value)} /></label>
      </div>
      <div className="pay-sheet" role="region" aria-label="Payment entry sheet" tabIndex={0}>
        <div className="pay-grid pay-head" aria-hidden="true">{["S.No.","Supplier *","Amount (₹) *","Site *","Subcontract *","Purpose *","Reference","Invoice Upload *",""].map((h,i)=><span key={i}>{h}</span>)}</div>
        {rows.map((r,i)=><fieldset key={r.id} className="pay-grid pay-row" disabled={busy}>
          <legend className="sr-only">Payment {i+1}</legend>
          <div className="pay-row-title"><strong>Payment {i+1}</strong>{!clarification&&<button type="button" className="link link--danger" onClick={()=>void remove(r)}>Remove</button>}</div>
          <strong className="pay-serial">{i+1}</strong>
          <label className="pay-field pay-supplier"><span>Supplier *</span><input aria-label={`Supplier, payment ${i+1}`} maxLength={120} placeholder="Supplier name" value={r.supplier} onChange={e=>change(r.id,{supplier:e.target.value})}/></label>
          <label className="pay-field"><span>Amount (₹) *</span><input aria-label={`Amount, payment ${i+1}`} inputMode="decimal" placeholder="0.00" maxLength={20} value={r.amount} onChange={e=>change(r.id,{amount:e.target.value})}/></label>
          <label className="pay-field"><span>Site *</span><select aria-label={`Site, payment ${i+1}`} value={r.siteId??""} disabled={!!clarification||(r.version!==null&&r.siteId!==null)} onChange={e=>change(r.id,{siteId:e.target.value?Number(e.target.value):null})}><option value="">Select site</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          <label className="pay-field"><span>Subcontract *</span><select aria-label={`Subcontract, payment ${i+1}`} value={r.subcontract??""} onChange={e=>change(r.id,{subcontract:(e.target.value||null) as Subcontract|null})}><option value="">Select</option>{SUBCONTRACTS.map(s=><option key={s} value={s}>{subcontractLabel(s)}</option>)}</select></label>
          <label className="pay-field pay-purpose"><span>Purpose *</span><input aria-label={`Purpose, payment ${i+1}`} placeholder="Payment purpose" maxLength={300} value={r.purpose} onChange={e=>change(r.id,{purpose:e.target.value})}/></label>
          <label className="pay-field pay-reference"><span>Reference</span><input aria-label={`Reference, payment ${i+1}`} maxLength={100} placeholder="Invoice / ref. no." value={r.reference} onChange={e=>change(r.id,{reference:e.target.value})}/></label>
          <div className="pay-field pay-invoice"><span>Invoice Upload *</span>
            <div className="msr-upload-row"><InvoicePicker label={`Upload invoice, payment ${i+1}`} disabled={busy} onSelect={file=>selectFile(r.id,file)}/>
              {r.file?<><span className="msr-file-name" title={r.file.name}><FileText size={15}/>{r.file.name}</span><button type="button" className="link" aria-label="Clear selected invoice" onClick={()=>change(r.id,{file:null})}>×</button></>:r.invoice?<><InvoicePreview url={`/payments/invoice/${r.invoice.id}`} contentType={r.invoice.contentType} filename={r.invoice.filename}/><button type="button" className="link" aria-label="Remove saved invoice" onClick={()=>void clearSaved(r)}>×</button></>:null}
            </div>
          </div>
          {!clarification&&<button type="button" className="link link--danger pay-remove" aria-label={`Remove payment ${i+1}`} onClick={()=>void remove(r)}>×</button>}
        </fieldset>)}
      </div>
      {!editing&&<div className="pay-addline"><button type="button" className="button button--quiet" disabled={busy||rows.length>=MAX_BATCH_ROWS} onClick={()=>setRows(old=>[...old,blank(uuid())])}><Plus size={17}/> Add Payment</button><p className="hint">Images (JPEG, PNG, WebP) or PDFs · 5 MB each · * Required on submission</p></div>}
    </section>
    {clarification&&<label className="form pay-response"><span>Your response *</span><textarea maxLength={1000} rows={3} disabled={busy} value={response} onChange={e=>setResponse(e.target.value)} placeholder="Explain what was corrected."/></label>}
    {error&&<p className="form__error pay-note" role="alert">{error}</p>}
    {message&&<p className="form__done pay-note" role="status">{message}</p>}
    <div className="pay-total"><div><span>{rows.length} payment{rows.length!==1?"s":""} · Grand total</span><strong>{money(totalAmounts(rows.map(r=>r.amount)))}</strong></div><div className="pay-save-buttons"><button type="button" className="button button--quiet" disabled={busy} onClick={()=>void save(false)}>{busy?"Working…":clarification?"Save corrections":"Save Draft"}</button><button type="button" className="button" disabled={busy} onClick={()=>void save(true)}>{clarification?"Resubmit for Approval":"Submit for Approval"}</button></div></div>
    <p className="hint">Approved payments are read-only. The Director&apos;s approval authorizes a payment; it does not transfer money.</p>
  </div>;
}
