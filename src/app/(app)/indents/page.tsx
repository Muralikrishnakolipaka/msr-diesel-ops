import Link from "next/link";
import { Pencil } from "lucide-react";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { Refused } from "@/features/identity/domain/access";
import { listSites } from "@/features/sites/application/sites";
import { listIndents, indentSuppliers } from "@/features/records/application/records";
import { indianToday, subcontractLabel } from "@/features/payments/domain/payment";
import { RecordTabs,RecordFiltersBar,RecordPagination } from "@/components/app/record-ui";
import { IndentEntry,ConfirmPurchase } from "./entry";
import { uomLabel } from "@/features/records/domain/indent";
import "./indent-edit.css";

export const metadata={title:"Indent"};
export default async function Indents({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
  const {scope}=await requireUser();
  if(!scope.permissions.has("indent.view"))return <h1>Not available to your role</h1>;
  const params=await searchParams,canCreate=scope.permissions.has("indent.create"),entry=canCreate&&params.tab!=="records",sites=await listSites(db(),scope),today=indianToday();
  return <section className="records-module"><h1>Indent</h1><RecordTabs base="/indents" entry={entry} canCreate={canCreate} entryLabel="Create indent"/>
    {entry?<IndentEntry sites={sites.filter(s=>s.active).map(({id,name})=>({id,name}))} today={today} firstId={randomUUID()} suppliers={await indentSuppliers(db(),scope)}/>:await (async()=>{
      try{const result=await listIndents(db(),scope,params);
      return <section className="card record-panel"><header className="record-panel-head"><h2>Material requests &amp; purchases</h2><span className="hint">{result.count} records</span></header><RecordFiltersBar base="/indents" filters={result.filters} sites={sites} canExport={scope.permissions.has("indent.export")}/>
      <div className="record-table-wrap"><table className="table record-table"><thead><tr>{["S.No.","Date","Site","Subcontractor","Description","UOM","Quantity","Supplier","Status","Purchase date","Action"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{result.rows.map((r,i)=><tr key={r.id}><td data-label="S.No.">{(result.filters.page-1)*25+i+1}</td><td data-label="Request date">{r.requestDate}</td><td data-label="Site">{r.site}</td><td data-label="Subcontractor">{subcontractLabel(r.subcontract,"Not set")}</td><td data-label="Description"><strong>{r.description}</strong></td><td data-label="UOM">{uomLabel(r.uom)}</td><td data-label="Quantity">{r.quantity}</td><td data-label="Supplier">{r.supplier||"—"}{r.purchaseSupplier&&r.requestSupplier&&r.purchaseSupplier!==r.requestSupplier&&<small>Requested: {r.requestSupplier}</small>}</td><td data-label="Status"><span className={`record-status ${r.purchaseDate?"record-purchased":"record-requested"}`}>{r.purchaseDate?"Purchased":"Requested"}</span></td><td data-label="Purchase date">{r.purchaseDate||"—"}</td><td data-label="Action"><div className="indent-record-actions">{r.canEdit&&<Link href={`/indents/${r.id}/edit`} className="button button--quiet button--small" aria-label={`Edit ${r.description}`}><Pencil size={16} aria-hidden="true"/> Edit</Link>}{!r.purchaseDate&&scope.permissions.has("indent.confirm")&&<ConfirmPurchase key={r.revision} revision={r.revision} id={r.id} today={today} minimum={r.requestDate} supplier={r.supplier}/>}{!r.canEdit&&(r.purchaseDate||!scope.permissions.has("indent.confirm"))&&"—"}</div></td></tr>)}</tbody></table>{!result.rows.length&&<p className="record-empty hint">No records match your filters.</p>}</div><RecordPagination base="/indents" filters={result.filters} count={result.count}/></section>;
      }catch(e){if(e instanceof z.ZodError)return <p className="form__error" role="alert">{e.issues[0]?.message}</p>;if(e instanceof Refused)return <p className="form__error" role="alert">{e.message}</p>;throw e;}
    })()}
  </section>;
}
