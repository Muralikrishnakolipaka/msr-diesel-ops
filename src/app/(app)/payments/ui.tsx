import { ReportDownloads } from "@/components/app/report-downloads";
import Link from "next/link";
import { InvoicePreview } from "@/components/app/invoice-picker";
import { AutoForm } from "@/components/app/auto-form";
import { DirectorRowActions } from "./row-decision";
import { DirectorFilters } from "./director-filters";
import type { PaymentView } from "@/features/payments/application/payments";
import { money, SUBCONTRACTS, subcontractLabel, STATUS_LABEL, type PaymentStatus } from "@/features/payments/domain/payment";

export const paymentCode=(id:string)=>"PAY-"+id.slice(0,8).toUpperCase();
export const localTime=(value:string|null)=>value?new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}).format(new Date(value)):"—";
export function Status({status}:{status:PaymentStatus}){return <span className={`pay-status pay-status--${status}`}>{STATUS_LABEL[status]}</span>}
type Filters={q:string;site:number;subcontract?:string;status:string;from:string;to:string;sort?:string;page:number};
type List={rows:PaymentView[];count:number;pageSize:number;filters:Filters;summary:{status:PaymentStatus;count:number;amount:string}[]};
export function queryString(tab:string,filters:Partial<Filters>={}){
  const q=new URLSearchParams({tab});
  for(const [k,v] of Object.entries(filters))if(v!==undefined&&v!==null)q.set(k,String(v));
  return q.toString();
}
const SORTS=[["date","Date"],["supplier","Supplier"],["amount","Amount"],["site","Site"],["status","Status"]] as const;
export function PaymentList({list,sites,queue,canExport}:{list:List;sites:{id:number;name:string}[];queue:boolean;canExport:boolean}){
  const tab=queue?"director":"history",f=list.filters,pageCount=Math.max(1,Math.ceil(list.count/list.pageSize));
  // Drafts are still available in History and Payment Entry, not the Director queue.
  const summary=queue?(["pending","held","approved","clarification"] as const).flatMap(status=>list.summary.filter(s=>s.status===status)):list.summary;
  const filterContext=[
    f.status?STATUS_LABEL[f.status as PaymentStatus]:"Pending & Hold",
    f.site?sites.find(s=>s.id===f.site)?.name??"Selected site":"All sites",
    f.subcontract?f.subcontract==="unassigned"?"Not set":subcontractLabel(f.subcontract):"",
    f.from&&f.to?`${f.from} to ${f.to}`:f.from?`From ${f.from}`:f.to?`Through ${f.to}`:"All dates",
    f.q?`Search: ${f.q}`:"",
  ].filter(Boolean).join(" · ");
  const historyHref=(status:PaymentStatus)=>`/payments?${queryString(queue&&status!=="pending"&&status!=="held"?"history":tab,{...f,status:f.status===status?"":status,page:1})}`;
  const rowAction=(p:PaymentView)=>queue
    ? p.canDecide
      ? <DirectorRowActions key={`${p.id}-${p.version}`} id={p.id} version={p.version} supplier={p.supplier} amount={p.amount} site={p.site}/>
      : <span className="hint">—</span>
    : <div className="pay-links"><Link className="button button--quiet button--small" href={`/payments/${p.id}`}>Details</Link>{p.canEdit&&<Link className="button button--small" href={`/payments?tab=entry&edit=${p.id}`}>{p.status==="clarification"?"Respond":"Edit draft"}</Link>}{p.canReopen&&<Link className="button button--quiet button--small" href={`/payments/${p.id}#change`}>Change approval</Link>}</div>;
  const inv=(p:PaymentView)=>p.invoice?<InvoicePreview url={`/payments/invoice/${p.invoice.id}`} contentType={p.invoice.contentType} filename={p.invoice.filename}/>:<span className="hint">No invoice</span>;
  const serial=(index:number)=>(f.page-1)*list.pageSize+index+1;
  const supplier=(p:PaymentView)=>queue?<Link className="pay-id-link" href={`/payments/${p.id}`} title="Payment details">{p.supplier||"Untitled draft"}</Link>:p.supplier||"Untitled draft";
  const filterForm=<AutoForm className="form pay-filters" action="/payments" label="Payment filters" values={{q:f.q,site:String(f.site),subcontract:f.subcontract,status:f.status,from:f.from,to:f.to,sort:f.sort}}>
        <input type="hidden" name="tab" value={tab}/>
        <label className="pay-search">Search<input type="search" enterKeyHint="search" name="q" placeholder="Supplier, reference or ID" maxLength={100} defaultValue={f.q}/></label>
        <label>Site<select name="site" defaultValue={String(f.site)}><option value="0">All sites</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>Subcontract<select name="subcontract" defaultValue={f.subcontract??""}><option value="">All subcontracts</option>{SUBCONTRACTS.map(s=><option key={s} value={s}>{subcontractLabel(s)}</option>)}<option value="unassigned">Not set</option></select></label>
        <label>Status<select name="status" defaultValue={f.status}><option value="">{queue?"Pending & Hold":"All statuses"}</option>{(queue?(["pending","held"] as const):Object.keys(STATUS_LABEL) as PaymentStatus[]).map(s=><option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
        <label>From<input type="date" name="from" defaultValue={f.from}/></label><label>To<input type="date" name="to" defaultValue={f.to}/></label>
        <label>Sort by<select name="sort" defaultValue={f.sort??""}><option value="">{queue?"Oldest first":"Newest first"}</option>{SORTS.flatMap(([key,label])=>[["asc",key==="date"?"oldest first":key==="amount"?"low to high":"A to Z"],["desc",key==="date"?"newest first":key==="amount"?"high to low":"Z to A"]].map(([way,words])=><option key={key+way} value={`${key}_${way}`}>{label}, {words}</option>))}</select></label>
        <div className="pay-filter-buttons"><Link className="link" href={`/payments?tab=${tab}&from=&to=`}>Clear</Link></div>
      </AutoForm>;
  const column:Record<string,string>={"Payment / Date":"date",Supplier:"supplier","Amount (₹)":"amount",Site:"site",Status:"status"};
  const heading=(h:string)=>{
    const key=column[h];
    if(!key)return <th key={h}>{h}</th>;
    const up=f.sort===`${key}_asc`,down=f.sort===`${key}_desc`;
    return <th key={h} aria-sort={up?"ascending":down?"descending":undefined}><Link className="pay-sort" href={`/payments?${queryString(tab,{...f,sort:`${key}_${up?"desc":"asc"}`,page:1})}`}>{h}<span aria-hidden="true">{up?"↑":down?"↓":"↕"}</span></Link></th>;
  };
  return <>
    <div className={`pay-summary${queue?" pay-summary--director":""}`}>{summary.map(s=><Link key={s.status} href={historyHref(s.status)} aria-current={f.status===s.status?"true":undefined} className={`card pay-summary-card pay-summary-card--${s.status}${f.status===s.status?" pay-selected":""}`}>{queue?<span className="pay-summary-top"><Status status={s.status}/><strong>{s.count}</strong></span>:<><Status status={s.status}/><strong>{s.count}</strong></>}<span>{money(s.amount)}</span></Link>)}</div>
    <section className={`card pay-panel${queue?" pay-director-panel":""}`}>
      <div className="pay-panel-head"><div><h2>{queue?"Approval queue":"Payment History"}{queue&&<span className="pay-queue-count">{list.count} {list.count===1?"payment":"payments"}</span>}</h2>{queue&&<p className="hint pay-panel-description">Pending and held from all dates, oldest first, unless filtered.</p>}</div>
        {!queue&&canExport&&<ReportDownloads href={`/payments/excel?${queryString(tab,f)}`}/>}</div>
      {queue?<DirectorFilters key={queryString(tab,{...f,page:undefined})} context={filterContext}>{filterForm}</DirectorFilters>:filterForm}
      {list.rows.length===0?<p className="pay-empty hint">No payments match these filters.</p>:<>
      <div className="pay-table-scroll" role="region" aria-label="Payment records" tabIndex={0}><table className={`table pay-history-table${queue?" pay-queue-table":""}`}>
        <thead><tr>{[queue?"S.No.":"Payment / Date","Supplier","Amount (₹)","Site","Subcontract","Purpose / Reference","Invoice","Status","Action"].map(heading)}</tr></thead>
        <tbody>{list.rows.map((p,index)=><tr key={p.id}><td>{queue?<strong className="pay-queue-number">{serial(index)}</strong>:<><strong>{paymentCode(p.id)}</strong><small>{p.date}</small></>}</td><td><strong>{supplier(p)}</strong>{!queue&&<small>{p.creator}</small>}</td><td className="pay-money">{money(p.amount||null)}</td><td>{p.site||"—"}</td><td>{subcontractLabel(p.subcontract)}</td><td>{p.purpose||"—"}<small>{p.reference||"—"}</small></td><td>{inv(p)}</td><td><Status status={p.status}/></td><td>{rowAction(p)}</td></tr>)}</tbody>
      </table></div>
      <div className="pay-cards">{list.rows.map((p,index)=><article key={p.id} className="pay-payment-card"><div className="pay-card-head"><div>{queue?<div className="pay-card-supplier"><span className="pay-queue-number" aria-label={`Payment number ${serial(index)}`}>{serial(index)}.</span><strong>{supplier(p)}</strong></div>:<><strong>{supplier(p)}</strong><small>{paymentCode(p.id)} · {p.date}</small></>}</div><div><strong className="pay-money">{money(p.amount||null)}</strong><Status status={p.status}/></div></div><dl className="pay-card-data"><div><dt>Site</dt><dd>{p.site||"—"}</dd></div><div><dt>Subcontract</dt><dd>{subcontractLabel(p.subcontract)}</dd></div><div><dt>Reference</dt><dd>{p.reference||"—"}</dd></div><div className="pay-wide"><dt>Purpose</dt><dd>{p.purpose||"—"}</dd></div></dl>{p.directorRemarks&&(p.status==="held"||p.status==="clarification")&&<div className="pay-note pay-note--blue"><strong>Director remarks</strong><p>{p.directorRemarks}</p></div>}<div className={`pay-card-actions${queue?" pay-card-actions--queue":""}`}>{inv(p)}{rowAction(p)}</div></article>)}</div></>}
      <div className="pay-pagination"><span>{list.count} payments · Page {f.page} / {pageCount}</span><div>{f.page>1&&<Link className="button button--quiet button--small" href={`/payments?${queryString(tab,{...f,page:f.page-1})}`}>Previous</Link>}{f.page<pageCount&&<Link className="button button--quiet button--small" href={`/payments?${queryString(tab,{...f,page:f.page+1})}`}>Next</Link>}</div></div>
    </section>
  </>;
}
