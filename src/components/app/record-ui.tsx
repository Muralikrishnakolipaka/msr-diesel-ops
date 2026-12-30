import Link from "next/link";
import { Download } from "lucide-react";
import type { RecordFilters } from "@/features/records/application/records";

export type SiteChoice={id:number;name:string};
export function Sites({sites}:{sites:SiteChoice[]}){return <>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</>;}
export function RecordTabs({base,entry,canCreate,entryLabel}:{base:string;entry:boolean;canCreate:boolean;entryLabel:string}){
  return <nav className="record-tabs" aria-label="Record views">{canCreate&&<Link href={base} aria-current={entry?"page":undefined}>{entryLabel}</Link>}<Link href={base+"?tab=records"} aria-current={!entry?"page":undefined}>Records</Link></nav>;
}
const query=(f:RecordFilters,page?:number)=>new URLSearchParams({...Object.fromEntries(Object.entries(f).map(([k,v])=>[k,String(v)])),tab:"records",page:String(page??f.page)}).toString();
export function RecordFiltersBar({base,filters:f,sites,canExport,machineChoices}:{base:string;filters:RecordFilters;sites:SiteChoice[];canExport:boolean;machineChoices?:{machines:string[];vehicles:{id:number;name:string}[]}}){
  return <form method="GET" action={base} className="form record-filters">
    <input type="hidden" name="tab" value="records"/>
    <label>Search<input name="q" type="search" placeholder={machineChoices?"Registration or machine name":"Description or supplier"} defaultValue={f.q} maxLength={250}/></label>
    <label>Site<select name="site" defaultValue={f.site}><option value="0">All sites</option><Sites sites={sites}/></select></label>
    {machineChoices?<><label>Machine type<select name="machine" defaultValue={f.machine}><option value="">All machine types</option>{machineChoices.machines.map(m=><option key={m}>{m}</option>)}</select></label><label>Vehicle<select name="vehicle" defaultValue={f.vehicle}><option value="0">All vehicles</option>{machineChoices.vehicles.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label></>:<><label>Item<input name="item" placeholder="Exact item description" defaultValue={f.item} maxLength={250}/></label><label>Supplier<input name="supplier" defaultValue={f.supplier} placeholder="All suppliers" maxLength={120}/></label><label>Status<select name="status" defaultValue={f.status}><option value="">All statuses</option><option value="requested">Requested</option><option value="purchased">Purchased</option></select></label></>}
    <label>From<input type="date" name="from" defaultValue={f.from}/></label><label>To<input type="date" name="to" defaultValue={f.to}/></label>
    <div className="record-filter-actions"><button className="button" type="submit">Apply filters</button><Link className="button button--quiet" href={base+"?tab=records"}>Clear</Link>{canExport&&<a className="button button--quiet" href={base+"/excel?"+query(f)}><Download size={16}/>Excel</a>}</div>
  </form>;
}
export function RecordPagination({base,filters:f,count}:{base:string;filters:RecordFilters;count:number}){
  const pages=Math.max(1,Math.ceil(count/25));
  return <footer className="record-pagination"><span>{count} records · Page {f.page} / {pages}</span><div>{f.page>1&&<Link className="button button--quiet" href={base+"?"+query(f,f.page-1)}>Previous</Link>}{f.page<pages&&<Link className="button button--quiet" href={base+"?"+query(f,f.page+1)}>Next</Link>}</div></footer>;
}
