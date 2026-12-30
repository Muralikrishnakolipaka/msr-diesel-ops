"use client";
import { useState,useId } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useRecordQuery } from "@/components/app/record-client";
import type { SiteChoice } from "@/components/app/record-ui";
import type { IndentRow, indentSuggestions } from "@/features/records/application/records";
import { saveIndents, purchaseIndent } from "./actions";
const blank=(id:string,date:string):IndentRow=>({id,date,siteId:0,description:"",uom:"No",quantity:"",supplier:""});
function Description({value,onChange,label}:{value:string;onChange:(s:string)=>void;label:string}){
  const id=useId();
  const {data,busy,error}=useRecordQuery<Awaited<ReturnType<typeof indentSuggestions>>>(value.trim().length>=2?"/indents/suggestions?q="+encodeURIComponent(value):null);
  return <div className="record-description"><label>{label}<input list={id} maxLength={250} required value={value} onChange={e=>onChange(e.target.value)} placeholder="Search or enter material"/></label>
    <datalist id={id}>{data?.items.map(item=><option key={item} value={item}/>)}</datalist>
    {busy&&<small className="hint">Searching previous records…</small>}{error&&<small className="hint">{error}</small>}
    {data?.items.length? <div className="record-suggestions">{data.items.filter(item=>item!==value).slice(0,4).map(item=><button className="button button--quiet button--small" key={item} type="button" onClick={()=>onChange(item)}>{item}</button>)}</div>:null}
    {data?.history.length?<details open className="record-previous"><summary>Previous purchases ({data.history.length})</summary>{data.history.map(r=><div className="record-previous-line" key={r.id}><strong>{r.purchaseDate} · {r.site}</strong><span>{r.description} · {r.quantity} {r.uom==="No"?"No.":r.uom}</span><span>{r.supplier}</span></div>)}<Link href={"/indents?tab=records&status=purchased&item="+encodeURIComponent(value)}>View all purchase history</Link></details>:null}
  </div>;
}
export function IndentEntry({sites,today,firstId,suppliers}:{sites:SiteChoice[];today:string;firstId:string;suppliers:string[]}){
  const [rows,setRows]=useState([blank(firstId,today)]),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const router=useRouter(),supplierList=useId();
  const change=(id:string,patch:Partial<IndentRow>)=>setRows(old=>old.map(r=>r.id===id?{...r,...patch}:r));
  async function save(){setBusy(true);setError("");try{const res=await saveIndents(rows);if(res.error)setError(res.error);else{router.push("/indents?tab=records");router.refresh();}}catch{setError("Connection interrupted. Retry with the same rows or check Records.");}finally{setBusy(false);}}
  return <form className="card record-panel" onSubmit={e=>{e.preventDefault();void save();}}>
    <header className="record-panel-head"><h2>New material requests</h2><span className="hint">{rows.length} item{rows.length===1?"":"s"}</span></header>
    <datalist id={supplierList}>{suppliers.map(s=><option key={s} value={s}/>)}</datalist><div className="record-entry-list">{rows.map((r,i)=><fieldset className="record-entry-row indent-entry-row" key={r.id} disabled={busy}>
      <legend className="sr-only">Item {i+1}</legend><strong className="record-row-number">{i+1}</strong>
      <label>Date<input required type="date" max={today} value={r.date} onChange={e=>change(r.id,{date:e.target.value})}/></label>
      <label>Site<select required value={Number(r.siteId)||""} onChange={e=>change(r.id,{siteId:Number(e.target.value)})}><option value="">Select site</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <Description label="Description" value={r.description} onChange={description=>change(r.id,{description})}/>
      <label>UOM<select value={r.uom} onChange={e=>change(r.id,{uom:e.target.value as IndentRow["uom"]})}><option value="No">No.</option><option>L</option><option>Set</option></select></label>
      <label>Quantity<input required type="number" min="0.001" max="99999999999.999" step="0.001" inputMode="decimal" value={r.quantity} onChange={e=>change(r.id,{quantity:e.target.value})}/></label>
      <label>Supplier<input list={supplierList} maxLength={120} value={r.supplier} onChange={e=>change(r.id,{supplier:e.target.value})} placeholder="Supplier name"/></label>
      <button type="button" aria-label={`Remove item ${i+1}`} className="button button--quiet record-remove" disabled={rows.length===1} onClick={()=>setRows(old=>old.filter(x=>x.id!==r.id))}><Trash2 size={17}/></button>
    </fieldset>)}</div>
    {error&&<p role="alert" className="form__error">{error}</p>}
    <footer className="record-panel-actions"><button type="button" className="button button--quiet" disabled={busy||rows.length>=100} onClick={()=>setRows(old=>[...old,{...blank(crypto.randomUUID(),old.at(-1)?.date??today),siteId:old.at(-1)?.siteId??0}])}><Plus size={17}/> Add Item</button><button type="submit" disabled={busy} className="button">{busy?"Saving…":"Save requests"}</button></footer>
  </form>;
}
export function ConfirmPurchase({id,supplier,today,minimum}:{id:string;supplier:string;today:string;minimum:string}){
  const [open,setOpen]=useState(false),[date,setDate]=useState(today),[name,setName]=useState(supplier),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const router=useRouter();
  return <>{!open?<button className="button button--quiet button--small" onClick={()=>setOpen(true)}>Confirm purchase</button>:<form className="record-confirm form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{const result=await purchaseIndent({id,date,supplier:name});if(result.error)setError(result.error);else{setOpen(false);router.refresh();}}catch{setError("Unable to confirm. Check records.");}finally{setBusy(false);}}}><label>Purchase date<input type="date" required min={minimum} max={today} value={date} onChange={e=>setDate(e.target.value)}/></label><label>Purchase supplier<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>{error&&<p role="alert" className="form__error">{error}</p>}<button className="button" disabled={busy}>Confirm purchase</button><button className="button button--quiet" type="button" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button></form>}</>;
}
