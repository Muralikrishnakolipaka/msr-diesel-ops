"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Decision } from "@/features/payments/domain/payment";
import { decide } from "../actions";

export function DirectorDecision({id,version,approved=false}:{id:string;version:number;approved?:boolean}){
  const [choice,setChoice]=useState<Decision|null>(null),[remark,setRemark]=useState(""),[error,setError]=useState(""),[busy,start]=useTransition();
  const router=useRouter();
  const choices=[{status:"approved",label:"Approve"},{status:"held",label:"Hold"},{status:"clarification",label:"Clarification"}] as const;
  const offered=approved?choices.filter(c=>c.status!=="approved"):choices;
  const confirm=()=>{
    if(!choice||busy)return;
    if(choice!=="approved"&&!remark.trim()){setError("Director remarks are required.");return;}
    start(async()=>{try{const result=await decide({id,version,decision:choice,remark});if(result.error){setError(result.error);return;}router.push("/payments?tab=director");router.refresh();}catch{setError("Connection interrupted. Reload the payment to check its status.");}});
  };
  return <section className="pay-decision" id="change"><h2>{approved?"Change approval":"Director decision"}</h2>
    {approved&&<p className="hint">Approved by mistake? Choose Hold to stop it and decide again later, or Clarification to send it back to be corrected. If the money has already been paid, this does not bring it back.</p>}
    <div className={`pay-decision-buttons${approved?" pay-decision-buttons--two":""}`}>{offered.map(c=><button key={c.status} className={`pay-decision-button pay-status--${c.status}`} aria-pressed={choice===c.status} disabled={busy} onClick={()=>{setChoice(c.status);setError("");}}>{c.label}</button>)}</div>
    <label className="form pay-response">Director remarks {approved||choice==="held"||choice==="clarification"?"*":"(optional)"}<textarea maxLength={1000} rows={3} value={remark} onChange={e=>setRemark(e.target.value)} disabled={busy} placeholder="Add a comment"/></label>
    <p className="hint">{choice==="approved"?"Approval locks the payment. Only a Director can change it afterwards.":"Remarks are mandatory for Hold and Clarification."}</p>
    {error&&<p className="form__error" role="alert">{error}</p>}
    <button type="button" className="button" disabled={busy||choice===null} onClick={confirm}>{busy?"Saving…":choice==="approved"?"Confirm approval":choice==="held"?"Confirm hold":choice==="clarification"?"Request clarification":"Confirm decision"}</button>
  </section>;
}
