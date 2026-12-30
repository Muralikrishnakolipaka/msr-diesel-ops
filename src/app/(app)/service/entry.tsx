"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InvoicePicker, InvoicePreview } from "@/components/app/invoice-picker";
import { useRecordQuery } from "@/components/app/record-client";
import type { SiteChoice } from "@/components/app/record-ui";
import type { listServices, serviceChoices } from "@/features/records/application/records";
import { MAX_INVOICE_BYTES } from "@/features/payments/domain/payment";
export function ServiceEntry({sites,today,firstId}:{sites:SiteChoice[];today:string;firstId:string}){
  const [date,setDate]=useState(today),[site,setSite]=useState(""),[type,setType]=useState(""),[asset,setAsset]=useState(""),[search,setSearch]=useState(""),[unit,setUnit]=useState("hours"),[reading,setReading]=useState(""),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const router=useRouter();
  const choices=useRecordQuery<Awaited<ReturnType<typeof serviceChoices>>>(site&&date?"/service/vehicles?site="+site+"&date="+encodeURIComponent(date):null);
  const history=useRecordQuery<Awaited<ReturnType<typeof listServices>>>(asset?"/service/previous?asset="+asset:null);
  const machines=choices.data??[],types=[...new Set(machines.map(m=>m.type||"Unclassified"))].sort();
  const vehicles=machines.filter(m=>(m.type||"Unclassified")===type&&[m.label,m.name,m.registration].join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  function reset(){setType("");setAsset("");setSearch("");}
  async function save(){if(!file){setError("Attach a service invoice.");return;}setBusy(true);setError("");try{
    const data=new FormData();for(const [k,v] of Object.entries({id:firstId,date,siteId:site,assetId:asset,unit,reading}))data.set(k,v);data.set("invoice",file);data.set("kind","service");
    const response=await fetch("/payments/invoice/upload",{method:"POST",body:data,credentials:"same-origin"}),json=await response.json();
    if(!response.ok||json.error)setError(json.error??"Unable to save service.");else{router.push("/service?tab=records");router.refresh();}
  }catch{setError("Connection interrupted. Check records or retry the same service.");}finally{setBusy(false);}}
  return <section className="card record-panel"><header className="record-panel-head service-panel-head"><h2>Record a service</h2><label className="service-search">Search vehicle<input type="search" disabled={!type||busy} placeholder="Reg. no. or machine name" value={search} onChange={e=>{setSearch(e.target.value);setAsset("");}}/></label></header>
    <form onSubmit={e=>{e.preventDefault();void save();}}><fieldset disabled={busy} className="record-entry-row service-entry-row">
      <legend className="sr-only">Service 1</legend><strong className="record-row-number">1</strong>
      <label>Date<input type="date" required max={today} value={date} onChange={e=>{setDate(e.target.value);reset();}}/></label>
      <label>Site<select required value={site} onChange={e=>{setSite(e.target.value);reset();}}><option value="">Select site</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Machine Type<select required disabled={!site||choices.busy} value={type} onChange={e=>{setType(e.target.value);setAsset("");setSearch("");}}><option value="">Select type</option>{types.map(t=><option key={t}>{t}</option>)}</select>{choices.error&&<small className="form__error">{choices.error}</small>}{site&&!choices.busy&&choices.data&&!types.length&&<small>No machines assigned on this date.</small>}</label>
      <div className="service-vehicle"><label>Vehicle No.<select required disabled={!type} value={asset} onChange={e=>setAsset(e.target.value)}><option value="">Select vehicle</option>{vehicles.map(m=><option key={m.id} value={m.id}>{m.label}{m.name?" · "+m.name:""}</option>)}</select></label></div>
      <label>Service Reading<div className="record-reading"><input required type="number" min="0" max="99999999999.999" step="0.001" inputMode="decimal" value={reading} onChange={e=>setReading(e.target.value)}/><select aria-label="Meter unit" value={unit} onChange={e=>setUnit(e.target.value)}><option value="hours">Hours</option><option value="km">KM</option></select></div></label>
      <div className="record-invoice"><span>Invoice Upload *</span><div className="msr-upload-row"><InvoicePicker disabled={busy} label="Upload service invoice" onSelect={v=>{if(!v.size||v.size>MAX_INVOICE_BYTES||!["image/jpeg","image/png","image/webp","application/pdf"].includes(v.type)){setError("Choose a JPEG, PNG, WebP or PDF up to 5 MB.");return;}setFile(v);setError("");}}/>{file&&<><span className="msr-file-name" title={file.name}>{file.name}</span><button type="button" className="link" aria-label="Clear invoice" onClick={()=>setFile(null)}>×</button></>}</div></div>
    </fieldset>{error&&<p role="alert" className="form__error">{error}</p>}
    <footer className="record-panel-actions"><span className="hint">JPEG, PNG, WebP or PDF · 5 MB maximum</span><button type="submit" className="button" disabled={busy}>{busy?"Saving…":"Save service"}</button></footer></form>
    {asset&&<section className="record-service-previous"><h2>Previous services</h2>{history.busy?<p className="hint">Loading…</p>:history.error?<p role="alert">{history.error}</p>:history.data?.rows.length? <><div className="record-previous-services">{history.data.rows.map(r=><div key={r.id} className="record-previous-line"><strong>{r.serviceDate} · {r.site}</strong><span>{r.reading} {r.meterUnit==="hours"?"Hours":"KM"}</span><InvoicePreview url={`/service/invoice/${r.id}`} contentType={r.contentType} filename={r.filename}/></div>)}</div><Link href={"/service?tab=records&vehicle="+asset}>View full vehicle history</Link></>:<p className="hint">No previous services found.</p>}</section>}
  </section>;
}
