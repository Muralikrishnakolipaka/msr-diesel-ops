import Link from "next/link";
import { Eye, Download } from "lucide-react";
import { DirectorRowActions } from "./row-decision";
import type { PaymentView } from "@/features/payments/application/payments";
import { money, STATUS_LABEL, type PaymentStatus } from "@/features/payments/domain/payment";

export const paymentCode=(id:string)=>"PAY-"+id.slice(0,8).toUpperCase();
export const localTime=(value:string|null)=>value?new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"}).format(new Date(value)):"—";
export function Status({status}:{status:PaymentStatus}){return <span className={`pay-status pay-status--${status}`}>{STATUS_LABEL[status]}</span>}
type Filters={q:string;site:number;status:string;from:string;to:string;page:number};
type List={rows:PaymentView[];count:number;pageSize:number;filters:Filters;summary:{status:PaymentStatus;count:number;amount:string}[]};
export function queryString(tab:string,filters:Partial<Filters>={}){
  const q=new URLSearchParams({tab});
  for(const [k,v] of Object.entries(filters))if(v!==undefined&&v!==null)q.set(k,String(v));
  return q.toString();
}
export function PaymentList({list,sites,queue,canExport}:{list:List;sites:{id:number;name:string}[];queue:boolean;canExport:boolean}){
  const tab=queue?"director":"history",f=list.filters,pageCount=Math.max(1,Math.ceil(list.count/list.pageSize));
  const historyHref=(status:PaymentStatus)=>`/payments?${queryString(queue&&status!=="pending"&&status!=="held"?"history":tab,{...f,status:f.status===status?"":status,page:1})}`;
  const rowAction=(p:PaymentView)=>queue
    ? p.canDecide
      ? <DirectorRowActions key={`${p.id}-${p.version}`} id={p.id} version={p.version} supplier={p.supplier} amount={p.amount} site={p.site}/>
      : <span className="hint">—</span>
    : <div className="pay-links"><Link className="button button--quiet button--small" href={`/payments/${p.id}`}>Details</Link>{p.canEdit&&<Link className="button button--small" href={`/payments?tab=entry&edit=${p.id}`}>{p.status==="clarification"?"Respond":"Edit draft"}</Link>}</div>;
  const inv=(p:PaymentView)=>p.invoice?<a className="pay-icon-button pay-invoice-link" href={`/payments/invoice/${p.invoice.id}`} target="_blank" rel="noopener noreferrer" aria-label="Preview invoice" title="Preview invoice"><Eye size={20} aria-hidden="true"/></a>:<span className="hint">—</span>;
  const serial=(index:number)=>(f.page-1)*list.pageSize+index+1;
  const supplier=(p:PaymentView)=>queue?<Link className="pay-id-link" href={`/payments/${p.id}`} title="Payment details">{p.supplier||"Untitled draft"}</Link>:p.supplier||"Untitled draft";
  return <>
    <div className="pay-summary">{list.summary.map(s=><Link key={s.status} href={historyHref(s.status)} aria-current={f.status===s.status?"true":undefined} className={`card pay-summary-card ${f.status===s.status?"pay-selected":""}`}><Status status={s.status}/><strong>{s.count}</strong><span>{money(s.amount)}</span></Link>)}</div>
    <section className="card pay-panel">
      <div className="pay-panel-head"><div><h2>{queue?"Approval queue":"Payment History"}</h2><p className="hint">{queue?"Pending and held payments from all dates, oldest first, unless filtered.":"Search payment records and approval history."}</p></div>
        {!queue&&canExport&&<a className="button" href={`/payments/excel?${queryString(tab,f)}`}><Download size={16}/> Download Excel</a>}</div>
      <form className="form pay-filters" action="/payments" method="get">
        <input type="hidden" name="tab" value={tab}/>
        <label className="pay-search">Search<input name="q" placeholder="Supplier, reference or ID" maxLength={100} defaultValue={f.q}/></label>
        <label>Site<select name="site" defaultValue={String(f.site)}><option value="0">All sites</option>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>Status<select name="status" defaultValue={f.status}><option value="">{queue?"Pending & Hold":"All statuses"}</option>{(queue?(["pending","held"] as const):Object.keys(STATUS_LABEL) as PaymentStatus[]).map(s=><option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></label>
        <label>From<input type="date" name="from" defaultValue={f.from}/></label><label>To<input type="date" name="to" defaultValue={f.to}/></label>
        <div className="pay-filter-buttons"><button className="button button--quiet">Apply</button><Link className="link" href={`/payments?tab=${tab}&from=&to=`}>Clear</Link></div>
      </form>
      {list.rows.length===0?<p className="pay-empty hint">No payments match these filters.</p>:<>
      <div className="pay-table-scroll" role="region" aria-label="Payment records" tabIndex={0}><table className={`table pay-history-table${queue?" pay-queue-table":""}`}>
        <thead><tr>{[queue?"S.No.":"Payment / Date","Supplier","Amount (₹)","Site","Purpose / Reference","Invoice","Status","Action"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{list.rows.map((p,index)=><tr key={p.id}><td>{queue?<strong className="pay-queue-number">{serial(index)}</strong>:<><strong>{paymentCode(p.id)}</strong><small>{p.date}</small></>}</td><td><strong>{supplier(p)}</strong>{!queue&&<small>{p.creator}</small>}</td><td className="pay-money">{money(p.amount||null)}</td><td>{p.site||"—"}</td><td>{p.purpose||"—"}<small>{p.reference||"—"}</small></td><td>{inv(p)}</td><td><Status status={p.status}/></td><td>{rowAction(p)}</td></tr>)}</tbody>
      </table></div>
      <div className="pay-cards">{list.rows.map((p,index)=><article key={p.id} className="pay-payment-card"><div className="pay-card-head"><div>{queue?<div className="pay-card-supplier"><span className="pay-queue-number" aria-label={`Payment number ${serial(index)}`}>{serial(index)}.</span><strong>{supplier(p)}</strong></div>:<><strong>{supplier(p)}</strong><small>{paymentCode(p.id)} · {p.date}</small></>}</div><div><strong className="pay-money">{money(p.amount||null)}</strong><Status status={p.status}/></div></div><dl className="pay-card-data"><div><dt>Site</dt><dd>{p.site||"—"}</dd></div><div><dt>Reference</dt><dd>{p.reference||"—"}</dd></div><div className="pay-wide"><dt>Purpose</dt><dd>{p.purpose||"—"}</dd></div></dl>{p.directorRemarks&&(p.status==="held"||p.status==="clarification")&&<div className="pay-note pay-note--blue"><strong>Director remarks</strong><p>{p.directorRemarks}</p></div>}<div className={`pay-card-actions${queue?" pay-card-actions--queue":""}`}>{inv(p)}{rowAction(p)}</div></article>)}</div></>}
      <div className="pay-pagination"><span>{list.count} payments · Page {f.page} / {pageCount}</span><div>{f.page>1&&<Link className="button button--quiet button--small" href={`/payments?${queryString(tab,{...f,page:f.page-1})}`}>Previous</Link>}{f.page<pageCount&&<Link className="button button--quiet button--small" href={`/payments?${queryString(tab,{...f,page:f.page+1})}`}>Next</Link>}</div></div>
    </section>
  </>;
}
