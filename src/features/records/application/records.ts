import { createHash } from "node:crypto";
import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, requirePermission, coversSites, Refused } from "@/features/identity/domain/access";
import { indianToday, isBusinessDate, MAX_INVOICE_BYTES, SUBCONTRACTS } from "@/features/payments/domain/payment";
import type { ValidatedInvoice } from "@/features/payments/application/payments";
import { assignedMachines } from "@/features/operations/application/dpr-roster";

import { UOMS, canEditIndent } from "../domain/indent";

export const keyFor=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
const day=(s:string)=>new Date(s+"T00:00:00Z");
const dateText=(d:Date)=>d.toISOString().slice(0,10);
const date=z.string().refine(s=>isBusinessDate(s)&&s>= "1900-01-01"&&s<=indianToday(),"Choose a valid date, not in the future.");
const filterDate=z.string().refine(s=>!s||isBusinessDate(s),"Choose a valid date.").default("");
const decimal=z.string().trim().regex(/^\d{1,11}(\.\d{1,3})?$/,"Enter a number with up to three decimal places.").transform(s=>Number(s).toFixed(3));
const siteId=z.coerce.number().int().positive();
const indentRow=z.object({id:z.uuid(),date,siteId,subcontract:z.enum(SUBCONTRACTS,{error:"Select a subcontractor."}),description:z.string().trim().min(1).max(250),uom:z.enum(UOMS),quantity:decimal.refine(s=>Number(s)>0,"Quantity must be greater than zero."),supplier:z.string().trim().max(120)});
const indentEditInput=indentRow.extend({
  subcontract:z.enum(SUBCONTRACTS).nullable(),
  revision:z.number().int().min(0),
  purchaseDate:date.nullable(),
  purchaseSupplier:z.string().trim().max(120).nullable(),
  reason:z.string().trim().min(1,"Enter a reason for the correction.").max(500),
});
const serviceInput=z.object({id:z.uuid(),date,siteId,assetId:siteId,unit:z.enum(["hours","km"]),reading:decimal});
export type IndentRow=z.input<typeof indentRow>;
export type IndentEditInput=z.input<typeof indentEditInput>;
export type ServiceInput=z.input<typeof serviceInput>;
const scopeWhere=(actor:AccessScope)=>actor.sites==="all"?{}:{siteId:{in:[...actor.sites]}};
const allowed=(actor:AccessScope,site:number)=>{if(!coversSites(actor,[site]))throw new Refused("Site outside your access.");};
async function activeSite(db:PrismaClient|Prisma.TransactionClient,actor:AccessScope,id:number){
  allowed(actor,id);
  if(!(await db.site.findUnique({where:{id},select:{active:true}}))?.active)throw new Refused("Choose an active site.");
}
function duplicate(error:unknown,message:string):never{
  if(typeof error==="object"&&error!==null&&"code" in error&&error.code==="P2002")throw new Refused(message);
  throw error;
}
function indentIdentity(r: Pick<z.output<typeof indentRow>,"siteId"|"date"|"description"|"uom"|"quantity"|"supplier">) {
  const descriptionKey=keyFor(r.description);
  if(!descriptionKey||descriptionKey.length>250)throw new Refused("Enter a valid description.");
  const requestKey=createHash("sha256").update(JSON.stringify([r.siteId,r.date,descriptionKey,r.uom,r.quantity,keyFor(r.supplier)])).digest("hex");
  return {descriptionKey,requestKey};
}
export async function createIndents(db:PrismaClient,actor:AccessScope,raw:unknown){
  requirePermission(actor,"indent.view");requirePermission(actor,"indent.create");
  const rows=z.array(indentRow).min(1).max(100).parse(raw);
  if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new Refused("Duplicate item rows.");
  try{return await db.$transaction(async tx=>{
    for(const r of rows){
      await activeSite(tx,actor,r.siteId);
      const {descriptionKey,requestKey}=indentIdentity(r);
      const previous=await tx.indentItem.findUnique({where:{id:r.id}});
      if(previous?.deletedAt)throw new Refused("This item was deleted. Start a new request.");
      if(previous&&previous.createdBy===actor.userId&&previous.requestKey===requestKey&&previous.subcontract===r.subcontract)continue;
      if(previous)throw new Refused("Item already saved. Refresh the records.");
      await tx.indentItem.create({data:{id:r.id,requestDate:day(r.date),siteId:r.siteId,subcontract:r.subcontract,description:r.description,descriptionKey,uom:r.uom,quantity:r.quantity,supplier:r.supplier,requestKey,createdBy:actor.userId,createdByName:actor.userName}});
      await record(tx,{actor,action:"indent.requested",subjectType:"indent",subjectId:r.id,siteId:r.siteId,after:{date:r.date,subcontract:r.subcontract,description:r.description,uom:r.uom,quantity:r.quantity,supplier:r.supplier}});
    }
    return rows.length;
  },{timeout:30000});}catch(error){duplicate(error,"An identical request already exists for this site and date.");}
}
export async function confirmIndent(db:PrismaClient,actor:AccessScope,raw:unknown){
  requirePermission(actor,"indent.view");requirePermission(actor,"indent.confirm");
  const input=z.object({id:z.uuid(),revision:z.number().int().min(0),date,supplier:z.string().trim().min(1,"Enter the purchase supplier.").max(120)}).parse(raw);
  return db.$transaction(async tx=>{
    const item=await tx.indentItem.findFirst({where:{id:input.id,deletedAt:null,...scopeWhere(actor)}});
    if(!item)throw new Refused();
    if(item.purchaseDate)throw new Refused("This purchase has already been confirmed.");
    if(input.revision!==item.revision)throw new Refused("This request has changed. Refresh the records and try again.");
    if(input.date<dateText(item.requestDate))throw new Refused("Purchase cannot be before the request date.");
    const changed=await tx.indentItem.updateMany({where:{id:item.id,revision:item.revision,purchaseDate:null,deletedAt:null},data:{purchaseDate:day(input.date),purchaseSupplier:input.supplier,confirmedAt:new Date(),confirmedBy:actor.userId,confirmedByName:actor.userName,revision:{increment:1}}});
    if(changed.count!==1)throw new Refused("This request has changed. Refresh the records and try again.");
    await record(tx,{actor,action:"indent.purchased",subjectType:"indent",subjectId:item.id,siteId:item.siteId,before:{supplier:item.supplier},after:{purchaseDate:input.date,supplier:input.supplier}});
  });
}
const editableIndentSelect={
  id:true,revision:true,requestDate:true,siteId:true,subcontract:true,description:true,uom:true,quantity:true,supplier:true,
  purchaseDate:true,purchaseSupplier:true,createdBy:true,
} satisfies Prisma.IndentItemSelect;
type EditableIndent=Prisma.IndentItemGetPayload<{select:typeof editableIndentSelect}>;
function editSnapshot(item:EditableIndent){
  return {siteId:item.siteId,date:dateText(item.requestDate),subcontract:item.subcontract,description:item.description,uom:item.uom,
    quantity:item.quantity.toFixed(3),supplier:item.supplier,purchaseDate:item.purchaseDate?dateText(item.purchaseDate):null,purchaseSupplier:item.purchaseSupplier};
}
export async function getEditableIndent(db:PrismaClient,actor:AccessScope,id:unknown){
  requirePermission(actor,"indent.view");
  const item=await db.indentItem.findFirst({where:{id:z.uuid().parse(id),deletedAt:null,...scopeWhere(actor)},select:editableIndentSelect});
  if(!item||!canEditIndent(actor,item))throw new Refused();
  return {id:item.id,revision:item.revision,...editSnapshot(item)};
}
export type EditableIndentData=Awaited<ReturnType<typeof getEditableIndent>>;

export async function editIndent(db:PrismaClient,actor:AccessScope,raw:unknown){
  requirePermission(actor,"indent.view");
  if(!actor.permissions.has("indent.create")&&!actor.permissions.has("indent.confirm"))throw new Refused();
  const r=indentEditInput.parse(raw);
  try{return await db.$transaction(async tx=>{
    const item=await tx.indentItem.findFirst({where:{id:r.id,deletedAt:null,...scopeWhere(actor)},select:editableIndentSelect});
    if(!item||!canEditIndent(actor,item))throw new Refused();
    if(r.revision!==item.revision)throw new Refused("This request has changed. Refresh the records and try again.");
    allowed(actor,r.siteId);
    if(r.siteId!==item.siteId)await activeSite(tx,actor,r.siteId);
    if(item.subcontract!==null&&r.subcontract===null)throw new Refused("Select a subcontractor.");
    if(item.purchaseDate){
      if(!r.purchaseDate||!r.purchaseSupplier)throw new Refused("Enter the purchase date and supplier.");
      if(r.purchaseDate<r.date)throw new Refused("Purchase cannot be before the request date.");
    }else if(r.purchaseDate!==null||r.purchaseSupplier!==null){
      throw new Refused("Use Confirm purchase to record a purchase.");
    }
    const before=editSnapshot(item);
    const after={siteId:r.siteId,date:r.date,subcontract:r.subcontract,description:r.description,uom:r.uom,quantity:r.quantity,
      supplier:r.supplier,purchaseDate:r.purchaseDate,purchaseSupplier:r.purchaseSupplier};
    if(JSON.stringify(before)===JSON.stringify(after))return r.id;
    const {descriptionKey,requestKey}=indentIdentity(r);
    const changed=await tx.indentItem.updateMany({
      where:{id:item.id,revision:r.revision,siteId:item.siteId,purchaseDate:item.purchaseDate,deletedAt:null},
      data:{siteId:r.siteId,requestDate:day(r.date),subcontract:r.subcontract,description:r.description,descriptionKey,uom:r.uom,
        quantity:r.quantity,supplier:r.supplier,requestKey,purchaseDate:r.purchaseDate?day(r.purchaseDate):null,
        purchaseSupplier:r.purchaseSupplier,revision:{increment:1}},
    });
    if(changed.count!==1)throw new Refused("This request has changed. Refresh the records and try again.");
    // A cross-site correction contains both sites’ data; only all-sites activity viewers can read it.
    await record(tx,{actor,action:"indent.corrected",subjectType:"indent",subjectId:item.id,subjectName:r.description,siteId:item.siteId===r.siteId?r.siteId:undefined,before,after:{...after,reason:r.reason}});
    return r.id;
  });}catch(error){duplicate(error,"An identical request already exists for this site and date.");}
}
/** Archive rather than physically delete. The original purchase, attribution and audit trail remain. */
export async function deleteIndent(db:PrismaClient,actor:AccessScope,raw:unknown){
  requirePermission(actor,"indent.view");
  if(!actor.permissions.has("indent.create")&&!actor.permissions.has("indent.confirm"))throw new Refused();
  const input=z.object({id:z.uuid(),revision:z.number().int().min(0)}).parse(raw);
  return db.$transaction(async tx=>{
    const item=await tx.indentItem.findFirst({where:{id:input.id,deletedAt:null,...scopeWhere(actor)},select:{...editableIndentSelect,requestKey:true}});
    if(!item||!canEditIndent(actor,item))throw new Refused();
    if(item.revision!==input.revision)throw new Refused("This request has changed. Refresh the records and try again.");
    const deletedAt=new Date();
    const changed=await tx.indentItem.updateMany({
      where:{id:item.id,revision:input.revision,siteId:item.siteId,purchaseDate:item.purchaseDate,deletedAt:null},
      data:{deletedAt,requestKey:null,revision:{increment:1}},
    });
    if(changed.count!==1)throw new Refused("This request has changed. Refresh the records and try again.");
    await record(tx,{actor,action:"indent.deleted",subjectType:"indent",subjectId:item.id,subjectName:item.description,siteId:item.siteId,
      before:{...editSnapshot(item),requestKey:item.requestKey},after:{deletedAt:deletedAt.toISOString()}});
    return item.id;
  });
}
const filters=z.object({q:z.string().trim().max(250).default(""),site:z.coerce.number().int().min(0).default(0),from:filterDate,to:filterDate,supplier:z.string().trim().max(120).default(""),item:z.string().trim().max(250).default(""),status:z.enum(["","requested","purchased"]).default(""),machine:z.string().trim().max(60).default(""),vehicle:z.coerce.number().int().min(0).default(0),page:z.coerce.number().int().min(1).max(100000).default(1)}).refine(f=>!f.from||!f.to||f.from<=f.to,"From date must precede To date.");
export function parseRecordFilters(raw:unknown){return filters.parse(raw);}
export type RecordFilters=z.output<typeof filters>;
const range=(f:RecordFilters)=>({...f.from?{gte:day(f.from)}:{},...f.to?{lte:day(f.to)}:{}});
const indentSelect={id:true,revision:true,createdBy:true,siteId:true,requestDate:true,site:{select:{name:true}},subcontract:true,description:true,uom:true,quantity:true,supplier:true,purchaseSupplier:true,purchaseDate:true,createdByName:true,confirmedByName:true} satisfies Prisma.IndentItemSelect;
const indentView=(r:Prisma.IndentItemGetPayload<{select:typeof indentSelect}>)=>({
  id:r.id,revision:r.revision,site:r.site.name,subcontract:r.subcontract,description:r.description,uom:r.uom,quantity:r.quantity.toString(),
  requestSupplier:r.supplier,supplier:r.purchaseSupplier??r.supplier,purchaseSupplier:r.purchaseSupplier,requestDate:dateText(r.requestDate),
  purchaseDate:r.purchaseDate?dateText(r.purchaseDate):null,createdByName:r.createdByName,confirmedByName:r.confirmedByName,
});
export async function listIndents(db:PrismaClient,actor:AccessScope,raw:unknown,excel=false){
  requirePermission(actor,"indent.view");if(excel)requirePermission(actor,"indent.export");
  const f=filters.parse(raw);if(f.site)allowed(actor,f.site);
  const where:Prisma.IndentItemWhereInput={deletedAt:null,AND:[scopeWhere(actor),f.site?{siteId:f.site}:{},f.from||f.to?{requestDate:range(f)}:{},f.item?{descriptionKey:keyFor(f.item)}:{},f.supplier?{OR:[{supplier:{contains:f.supplier}},{purchaseSupplier:{contains:f.supplier}}]}:{},f.status?{purchaseDate:f.status==="purchased"?{not:null}:null}:{},f.q?{OR:[{description:{contains:f.q}},{supplier:{contains:f.q}},{purchaseSupplier:{contains:f.q}}]}:{}]};
  const [rows,count]=await Promise.all([db.indentItem.findMany({where,select:indentSelect,orderBy:[{requestDate:"desc"},{id:"desc"}],skip:excel?0:(f.page-1)*25,take:excel?5001:25}),db.indentItem.count({where})]);
  if(excel){if(rows.length>5000)throw new Refused("Narrow your filters to export at most 5,000 records.");await record(db,{actor,action:"indent.exported",subjectType:"indent",subjectId:"records",after:{count:rows.length}});}
  return {rows:rows.map(r=>({...indentView(r),canEdit:canEditIndent(actor,r)})),count,filters:f};
}
export async function indentSuggestions(db:PrismaClient,actor:AccessScope,site:unknown,q:string,rawPage:unknown=1){
  requirePermission(actor,"indent.view");
  const selectedSite=siteId.parse(site);
  allowed(actor,selectedSite);
  const query=keyFor(z.string().max(250).parse(q));
  const page=z.coerce.number().int().min(1).max(100000).parse(rawPage);
  const pageSize=25;
  if(!query)return {items:[],history:[],count:0,page,pageSize};
  const where:Prisma.IndentItemWhereInput={deletedAt:null,siteId:selectedSite,descriptionKey:query,purchaseDate:{not:null}};
  const [items,history,count]=await Promise.all([
    db.indentItem.groupBy({by:["descriptionKey"],where:{deletedAt:null,siteId:selectedSite,descriptionKey:{contains:query}},_min:{description:true},orderBy:{descriptionKey:"asc"},take:15}),
    db.indentItem.findMany({where,select:indentSelect,orderBy:[{purchaseDate:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize}),
    db.indentItem.count({where}),
  ]);
  return {items:items.flatMap(i=>i._min.description?[i._min.description]:[]),history:history.map(indentView),count,page,pageSize};
}
export async function indentSuppliers(db:PrismaClient,actor:AccessScope){
  requirePermission(actor,"indent.view");
  const [requested,purchased]=await Promise.all([
    db.indentItem.groupBy({by:["supplier"],where:{deletedAt:null,...scopeWhere(actor),supplier:{not:""}},orderBy:{supplier:"asc"},take:250}),
    db.indentItem.groupBy({by:["purchaseSupplier"],where:{deletedAt:null,...scopeWhere(actor),purchaseSupplier:{not:null}},orderBy:{purchaseSupplier:"asc"},take:250})
  ]);
  return [...new Set([...requested.map(r=>r.supplier),...purchased.flatMap(r=>r.purchaseSupplier?[r.purchaseSupplier]:[])])].sort();
}
export async function serviceChoices(db:PrismaClient|Prisma.TransactionClient,actor:AccessScope,site:number,when:string){
  requirePermission(actor,"service.view");requirePermission(actor,"service.create");
  const d=date.parse(when);await activeSite(db,actor,siteId.parse(site));
  return assignedMachines(db,site,d);
}
const serviceSelect={id:true,serviceDate:true,site:{select:{name:true}},assetId:true,machineType:true,registration:true,vehicleName:true,meterUnit:true,reading:true,filename:true,contentType:true,createdByName:true} satisfies Prisma.ServiceRecordSelect;
const serviceView=(r:Prisma.ServiceRecordGetPayload<{select:typeof serviceSelect}>)=>({...r,site:r.site.name,serviceDate:dateText(r.serviceDate),reading:r.reading.toString()});
export async function createService(db:PrismaClient,actor:AccessScope,raw:unknown,invoice:ValidatedInvoice){
  requirePermission(actor,"service.view");requirePermission(actor,"service.create");
  const r=serviceInput.parse(raw);
  if(!invoice.bytes.length||invoice.bytes.length>MAX_INVOICE_BYTES||!["image/jpeg","image/png","application/pdf"].includes(invoice.contentType))throw new Refused("Choose a valid invoice up to 5 MB.");
  try{return await db.$transaction(async tx=>{
    await activeSite(tx,actor,r.siteId);
    const prior=await tx.serviceRecord.findUnique({where:{id:r.id},select:{createdBy:true,siteId:true,assetId:true,serviceDate:true,meterUnit:true,reading:true,sha256:true}});
    if(prior){
      if(prior.createdBy===actor.userId&&prior.siteId===r.siteId&&prior.assetId===r.assetId&&dateText(prior.serviceDate)===r.date&&prior.meterUnit===r.unit&&prior.reading.toFixed(3)===r.reading&&prior.sha256===invoice.sha256)return r.id;
      throw new Refused("Service already saved. Refresh the records.");
    }
    const machine=(await serviceChoices(tx,actor,r.siteId,r.date)).find(a=>a.id===r.assetId);
    if(!machine)throw new Refused("This vehicle was not assigned to the selected site on that date.");
    await tx.serviceRecord.create({data:{id:r.id,serviceDate:day(r.date),siteId:r.siteId,assetId:r.assetId,machineType:machine.type||"Unclassified",registration:machine.registration,vehicleName:[machine.label,machine.name].filter(Boolean).join(" · ").slice(0,300),meterUnit:r.unit,reading:r.reading,filename:invoice.filename,contentType:invoice.contentType,size:invoice.bytes.length,sha256:invoice.sha256,bytes:invoice.bytes,createdBy:actor.userId,createdByName:actor.userName}});
    await record(tx,{actor,action:"service.recorded",subjectType:"service",subjectId:r.id,siteId:r.siteId,after:{date:r.date,assetId:r.assetId,reading:r.reading,unit:r.unit,invoice:invoice.filename,sha256:invoice.sha256}});
    return r.id;
  },{timeout:30000});}catch(error){duplicate(error,"An identical service reading already exists for this machine and date.");}
}
export async function listServices(db:PrismaClient,actor:AccessScope,raw:unknown,excel=false){
  requirePermission(actor,"service.view");if(excel)requirePermission(actor,"service.export");
  const f=filters.parse(raw);if(f.site)allowed(actor,f.site);
  const where:Prisma.ServiceRecordWhereInput={AND:[scopeWhere(actor),f.site?{siteId:f.site}:{},f.from||f.to?{serviceDate:range(f)}:{},f.machine?{machineType:f.machine}:{},f.vehicle?{assetId:f.vehicle}:{},f.q?{OR:[{registration:{contains:f.q}},{vehicleName:{contains:f.q}},{machineType:{contains:f.q}}]}:{}]};
  const [rows,count]=await Promise.all([db.serviceRecord.findMany({where,select:serviceSelect,orderBy:[{serviceDate:"desc"},{id:"desc"}],skip:excel?0:(f.page-1)*25,take:excel?5001:25}),db.serviceRecord.count({where})]);
  if(excel){if(rows.length>5000)throw new Refused("Narrow your filters to export at most 5,000 records.");await record(db,{actor,action:"service.exported",subjectType:"service",subjectId:"records",after:{count:rows.length}});}
  return {rows:rows.map(serviceView),count,filters:f};
}
export async function serviceFilterChoices(db:PrismaClient,actor:AccessScope){
  requirePermission(actor,"service.view");
  const [machines,vehicles]=await Promise.all([
    db.serviceRecord.groupBy({by:["machineType"],where:scopeWhere(actor),orderBy:{machineType:"asc"}}),
    db.serviceRecord.groupBy({by:["assetId"],where:scopeWhere(actor),_max:{vehicleName:true},orderBy:{assetId:"asc"}})
  ]);
  return {machines:machines.map(m=>m.machineType),vehicles:vehicles.map(v=>({id:v.assetId,name:v._max.vehicleName??String(v.assetId)}))};
}
export async function getServiceInvoice(db:PrismaClient,actor:AccessScope,id:string){
  requirePermission(actor,"service.view");
  const invoice=await db.serviceRecord.findFirst({where:{id:z.uuid().parse(id),...scopeWhere(actor)},select:{filename:true,contentType:true,bytes:true,size:true}});
  if(!invoice)throw new Refused("Invoice not available.");
  return invoice;
}
