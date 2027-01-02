"use client";

import Link from "next/link";
import { useId,useState } from "react";
import { useRouter } from "next/navigation";
import { SUBCONTRACTS,subcontractLabel,type Subcontract } from "@/features/payments/domain/payment";
import { UOMS,uomLabel,type IndentUom } from "@/features/records/domain/indent";
import type { EditableIndentData } from "@/features/records/application/records";
import type { SiteChoice } from "@/components/app/record-ui";
import { correctIndent } from "../../actions";

export function EditIndentForm({item,today,sites,suppliers}:{item:EditableIndentData;today:string;sites:SiteChoice[];suppliers:string[]}){
  const [fields,setFields]=useState(item),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const router=useRouter(), supplierList=useId();
  const purchased=item.purchaseDate!==null;
  const change=(patch:Partial<EditableIndentData>)=>setFields(old=>({...old,...patch}));
  async function save(){
    setBusy(true);setError("");
    try{
      const result=await correctIndent({...fields,reason});
      if(result.error)setError(result.error);
      else{router.push("/indents?tab=records");router.refresh();}
    }catch{setError("Connection interrupted. Check Records before trying again.");}
    finally{setBusy(false);}
  }
  return <form className="card record-panel" onSubmit={e=>{e.preventDefault();void save();}}>
    <header className="record-panel-head"><h2>{purchased?"Correct confirmed purchase":"Correct material request"}</h2><span className={`record-status ${purchased?"record-purchased":"record-requested"}`}>{purchased?"Purchased":"Requested"}</span></header>
    <datalist id={supplierList}>{suppliers.map(s=><option key={s} value={s}/>)}</datalist>
    <fieldset className="record-entry-row indent-edit-fields" disabled={busy}>
      <legend className="sr-only">Request details</legend>
      <label>Request date<input type="date" required min="1900-01-01" max={fields.purchaseDate||today} value={fields.date} onChange={e=>change({date:e.target.value})}/></label>
      <label>Site<select required value={fields.siteId} onChange={e=>change({siteId:Number(e.target.value)})}>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label className="indent-edit-mobile-wide">Subcontractor<select required={item.subcontract!==null} value={fields.subcontract??""} onChange={e=>change({subcontract:(e.target.value||null) as Subcontract|null})}>
        {item.subcontract===null&&<option value="">Not set (legacy)</option>}{SUBCONTRACTS.map(value=><option key={value} value={value}>{subcontractLabel(value)}</option>)}
      </select></label>
      <label className="indent-edit-wide">Description<input required maxLength={250} value={fields.description} onChange={e=>change({description:e.target.value})}/></label>
      <label>UOM<select value={fields.uom} onChange={e=>change({uom:e.target.value as IndentUom})}>{UOMS.map(value=><option key={value} value={value}>{uomLabel(value)}</option>)}</select></label>
      <label>Quantity<input required type="number" min="0.001" max="99999999999.999" step="0.001" inputMode="decimal" value={fields.quantity} onChange={e=>change({quantity:e.target.value})}/></label>
      <label className="indent-edit-mobile-wide">Requested supplier<input list={supplierList} maxLength={120} value={fields.supplier} onChange={e=>change({supplier:e.target.value})}/></label>
      {purchased&&<>
        <label>Purchase date<input type="date" required min={fields.date} max={today} value={fields.purchaseDate??""} onChange={e=>change({purchaseDate:e.target.value})}/></label>
        <label className="indent-edit-mobile-wide">Purchase supplier<input list={supplierList} required maxLength={120} value={fields.purchaseSupplier??""} onChange={e=>change({purchaseSupplier:e.target.value})}/></label>
      </>}
      <label className="indent-edit-reason">Reason for correction<textarea required rows={2} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="What needs correcting?"/></label>
    </fieldset>
    {error&&<p className="form__error indent-edit-error" role="alert">{error}</p>}
    <footer className="record-panel-actions"><Link className="button button--quiet" href="/indents?tab=records">Cancel</Link><button type="submit" className="button" disabled={busy}>{busy?"Saving…":"Save changes"}</button></footer>
  </form>;
}
