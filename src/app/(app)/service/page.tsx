import { randomUUID } from "node:crypto";
import { z } from "zod";
import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { Refused } from "@/features/identity/domain/access";
import { listSites } from "@/features/sites/application/sites";
import { listServices,serviceFilterChoices } from "@/features/records/application/records";
import { indianToday } from "@/features/payments/domain/payment";
import { RecordTabs,RecordFiltersBar,RecordPagination } from "@/components/app/record-ui";
import { InvoicePreview } from "@/components/app/invoice-picker";
import { ServiceEntry } from "./entry";
export const metadata={title:"Service Report"};
export default async function Service({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
  const {scope}=await requireUser();
  if(!scope.permissions.has("service.view"))return <h1>Not available to your role</h1>;
  const params=await searchParams,canCreate=scope.permissions.has("service.create"),entry=canCreate&&params.tab!=="records",sites=await listSites(db(),scope);
  return <section className="records-module"><h1>Service Report</h1><RecordTabs base="/service" entry={entry} canCreate={canCreate} entryLabel="Service entry"/>
    {entry?<ServiceEntry sites={sites.filter(s=>s.active).map(({id,name})=>({id,name}))} today={indianToday()} firstId={randomUUID()}/>:await (async()=>{
      try{const [result,choices]=await Promise.all([listServices(db(),scope,params),serviceFilterChoices(db(),scope)]);
      return <section className="card record-panel"><header className="record-panel-head"><h2>Service history</h2><span className="hint">{result.count} records</span></header><RecordFiltersBar base="/service" filters={result.filters} sites={sites} canExport={scope.permissions.has("service.export")} machineChoices={choices}/>
      <div className="record-table-wrap"><table className="table record-table"><thead><tr>{["S.No.","Date","Site","Machine Type","Vehicle No.","Service Reading","Invoice"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{result.rows.map((r,i)=><tr key={r.id}><td data-label="S.No.">{(result.filters.page-1)*25+i+1}</td><td data-label="Date">{r.serviceDate}</td><td data-label="Site">{r.site}</td><td data-label="Machine type">{r.machineType}</td><td data-label="Vehicle"><strong>{r.registration||r.vehicleName}</strong><small>{r.registration?r.vehicleName:""}</small></td><td data-label="Reading">{r.reading} {r.meterUnit==="hours"?"Hours":"KM"}</td><td data-label="Invoice"><InvoicePreview url={`/service/invoice/${r.id}`} contentType={r.contentType} filename={r.filename}/></td></tr>)}</tbody></table>{!result.rows.length&&<p className="record-empty hint">No records match your filters.</p>}</div><RecordPagination base="/service" filters={result.filters} count={result.count}/></section>;
      }catch(e){if(e instanceof z.ZodError)return <p className="form__error" role="alert">{e.issues[0]?.message}</p>;if(e instanceof Refused)return <p className="form__error" role="alert">{e.message}</p>;throw e;}
    })()}
  </section>;
}
