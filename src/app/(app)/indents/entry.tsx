"use client";
import { useState,useId } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useRecordQuery } from "@/components/app/record-client";
import type { SiteChoice } from "@/components/app/record-ui";
import type { IndentRow, indentSuggestions } from "@/features/records/application/records";
import { SUBCONTRACTS, subcontractLabel, type Subcontract } from "@/features/payments/domain/payment";
import { saveIndents, purchaseIndent } from "./actions";
import { UOMS, uomLabel } from "@/features/records/domain/indent";
type EditableIndentRow=Omit<IndentRow,"subcontract">&{subcontract:Subcontract|""};
const blank=(id:string,date:string):EditableIndentRow=>({id,date,siteId:0,subcontract:"",description:"",uom:"No",quantity:"",supplier:""});
type RowProps={
  row:EditableIndentRow; index:number; sites:SiteChoice[]; today:string; supplierList:string;
  busy:boolean; canRemove:boolean; change:(patch:Partial<EditableIndentRow>)=>void; remove:()=>void;
};
export function IndentEntryRow({row:r,index:i,sites,today,supplierList,busy,canRemove,change,remove}:RowProps){
  const id=useId();
  const selection=JSON.stringify([r.siteId,r.description.trim()]);
  const [pagination,setPagination]=useState({selection:"",page:1});
  const page=pagination.selection===selection?pagination.page:1;
  const site=sites.find(s=>s.id===Number(r.siteId));
  const url=site&&r.description.trim()?"/indents/suggestions?"+new URLSearchParams({site:String(site.id),q:r.description,page:String(page)}).toString():null;
  const {data,busy:loading,error}=useRecordQuery<Awaited<ReturnType<typeof indentSuggestions>>>(url);
  const pages=data?Math.max(1,Math.ceil(data.count/data.pageSize)):1;
  const move=(next:number)=>setPagination({selection,page:next});
  return <div className="indent-entry-group">
    <fieldset className="record-entry-row indent-entry-row" disabled={busy}>
      <legend className="sr-only">Item {i+1}</legend><strong className="record-row-number">{i+1}</strong>
      <label>Date<input required type="date" max={today} value={r.date} onChange={e=>change({date:e.target.value})}/></label>
      <label>Site<select required value={Number(r.siteId)||""} onChange={e=>change({siteId:Number(e.target.value)})}><option value="">Select site</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="indent-subcontract">Subcontractor<select required value={r.subcontract} onChange={e=>change({subcontract:e.target.value as EditableIndentRow["subcontract"]})}><option value="">Select subcontractor</option>{SUBCONTRACTS.map(value=><option key={value} value={value}>{subcontractLabel(value)}</option>)}</select></label>
      <div className="record-description"><label>Description<input list={id} maxLength={250} required value={r.description} onChange={e=>change({description:e.target.value})} placeholder="Search or enter material"/></label>
        <datalist id={id}>{data?.items.map(item=><option key={item} value={item}/>)}</datalist>
        {data?.items.length? <div className="record-suggestions">{data.items.filter(item=>item!==r.description).slice(0,4).map(item=><button className="button button--quiet button--small" key={item} type="button" onClick={()=>change({description:item})}>{item}</button>)}</div>:null}
      </div>
      <label>UOM<select value={r.uom} onChange={e=>change({uom:e.target.value as IndentRow["uom"]})}>{UOMS.map(value=><option key={value} value={value}>{uomLabel(value)}</option>)}</select></label>
      <label>Quantity<input required type="number" min="0.001" max="99999999999.999" step="0.001" inputMode="decimal" value={r.quantity} onChange={e=>change({quantity:e.target.value})}/></label>
      <label>Supplier<input list={supplierList} maxLength={120} value={r.supplier} onChange={e=>change({supplier:e.target.value})} placeholder="Supplier name"/></label>
      <button type="button" aria-label={`Remove item ${i+1}`} className="button button--quiet record-remove" disabled={!canRemove} onClick={remove}><Trash2 size={17}/></button>
    </fieldset>
    {url&&<section className="indent-purchase-history" aria-label={`Previous purchases for item ${i+1}`}>
      <div className="indent-history-head"><div><h3>Previous purchase history</h3><p className="hint">{site?.name} · {r.description.trim()}</p></div>{data&&<span className="hint">{data.count} confirmed purchase{data.count===1?"":"s"}</span>}</div>
      {loading?<p className="hint" role="status">Searching previous purchases…</p>:error?<p role="alert" className="form__error">{error}</p>:data?.history.length?
        <><div className="record-table-wrap"><table className="record-table indent-history-table"><thead><tr>{["Purchase date","Site","Subcontractor","Description","UOM","Quantity","Supplier"].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{data.history.map(h=><tr key={h.id}><td data-label="Purchase date">{h.purchaseDate}</td><td data-label="Site">{h.site}</td><td data-label="Subcontractor">{subcontractLabel(h.subcontract,"Not set")}</td><td data-label="Description">{h.description}</td><td data-label="UOM">{uomLabel(h.uom)}</td><td data-label="Quantity">{h.quantity}</td><td data-label="Supplier">{h.supplier}</td></tr>)}</tbody>
        </table></div>{pages>1&&<div className="record-pagination"><span>Page {page} / {pages}</span><div><button type="button" className="button button--quiet button--small" disabled={page<=1||busy} onClick={()=>move(page-1)}>Previous</button><button type="button" className="button button--quiet button--small" disabled={page>=pages||busy} onClick={()=>move(page+1)}>Next</button></div></div>}</>:<p className="hint" role="status">No confirmed purchases for this item at this site.</p>}
    </section>}
  </div>;
}
export function IndentEntry({sites,today,firstId,suppliers}:{sites:SiteChoice[];today:string;firstId:string;suppliers:string[]}){
  const [rows,setRows]=useState([blank(firstId,today)]),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const router=useRouter(),supplierList=useId();
  const change=(id:string,patch:Partial<EditableIndentRow>)=>setRows(old=>old.map(r=>r.id===id?{...r,...patch}:r));
  async function save(){setBusy(true);setError("");try{const res=await saveIndents(rows);if(res.error)setError(res.error);else{router.push("/indents?tab=records");router.refresh();}}catch{setError("Connection interrupted. Retry with the same rows or check Records.");}finally{setBusy(false);}}
  return <form className="card record-panel" onSubmit={e=>{e.preventDefault();void save();}}>
    <header className="record-panel-head"><h2>New material requests</h2><span className="hint">{rows.length} item{rows.length===1?"":"s"}</span></header>
    <datalist id={supplierList}>{suppliers.map(s=><option key={s} value={s}/>)}</datalist><div className="record-entry-list">{rows.map((r,i)=><IndentEntryRow key={r.id} row={r} index={i} sites={sites} today={today} supplierList={supplierList} busy={busy} canRemove={rows.length>1} change={patch=>change(r.id,patch)} remove={()=>setRows(old=>old.filter(x=>x.id!==r.id))}/>)}</div>
    {error&&<p role="alert" className="form__error">{error}</p>}
    <footer className="record-panel-actions"><button type="button" className="button button--quiet" disabled={busy||rows.length>=100} onClick={()=>setRows(old=>[...old,{...blank(crypto.randomUUID(),old.at(-1)?.date??today),siteId:old.at(-1)?.siteId??0,subcontract:old.at(-1)?.subcontract??""}])}><Plus size={17}/> Add Item</button><button type="submit" disabled={busy} className="button">{busy?"Saving…":"Save requests"}</button></footer>
  </form>;
}
export function ConfirmPurchase({id,revision,supplier,today,minimum}:{id:string;revision:number;supplier:string;today:string;minimum:string}){
  const [open,setOpen]=useState(false),[date,setDate]=useState(today),[name,setName]=useState(supplier),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const router=useRouter();
  return <>{!open?<button className="button button--quiet button--small" onClick={()=>setOpen(true)}>Confirm purchase</button>:<form className="record-confirm form" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{const result=await purchaseIndent({id,revision,date,supplier:name});if(result.error)setError(result.error);else{setOpen(false);router.refresh();}}catch{setError("Unable to confirm. Check records.");}finally{setBusy(false);}}}><label>Purchase date<input type="date" required min={minimum} max={today} value={date} onChange={e=>setDate(e.target.value)}/></label><label>Purchase supplier<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>{error&&<p role="alert" className="form__error">{error}</p>}<button className="button" disabled={busy}>Confirm purchase</button><button className="button button--quiet" type="button" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button></form>}</>;
}
