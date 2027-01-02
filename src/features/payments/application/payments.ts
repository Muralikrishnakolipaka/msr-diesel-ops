import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import { DIRECTOR } from "@/features/identity/domain/permissions";
import { type InsightRow, paymentPeriod } from "../domain/insights";
import { decisionError, editable, indianToday, reopenable, MAX_INVOICE_BYTES, PAYMENT_STATUSES, rupees, submissionError, toPaise } from "../domain/payment";
import { decisionInput, filterInput, idInput, rowVersionInput, saveInput, submitInput, type DecisionInput, type FilterInput, type SaveInput, type SubmitInput } from "./input";

const invoiceMetadata = { id: true, revision: true, filename: true, contentType: true, size: true, sha256: true, createdAt: true } satisfies Prisma.PaymentInvoiceSelect;
const summaryInclude = {
  batch: { select: { id: true, paymentDate: true, createdById: true, createdByName: true } },
  site: { select: { id: true, name: true } },
  invoices: { select: invoiceMetadata, orderBy: { revision: "desc" }, take: 1 },
  events: { where: { action: { in: ["approved", "held", "clarification"] } }, orderBy: { id: "desc" }, take: 1, select: { actorName: true } },
} satisfies Prisma.PaymentInclude;
type Loaded = Prisma.PaymentGetPayload<{ include: typeof summaryInclude }>;
type Tx = Prisma.TransactionClient;
const day = (value: string) => new Date(value + "T00:00:00.000Z");

export function directorAccess(actor: AccessScope): boolean {
  return actor.roleName === DIRECTOR && actor.permissions.has("payment.approve") && actor.permissions.has("payment.view");
}
function requireDirector(actor: AccessScope) {
  if (!directorAccess(actor)) throw new Refused("Only an authorized Director may decide payments.");
}
function canEdit(actor: AccessScope, p: Loaded): boolean {
  return actor.permissions.has("payment.create") && p.batch.createdById === actor.userId && editable(p.status);
}
function visible(actor: AccessScope): Prisma.PaymentWhereInput {
  const siteFilter: Prisma.PaymentWhereInput = actor.sites === "all" ? {} : {
    OR: [{ siteId: { in: [...actor.sites] } }, { siteId: null, batch: { createdById: actor.userId } }],
  };
  return {
    deletedAt: null,
    AND: [siteFilter, { OR: [{ status: { not: "draft" } }, { batch: { createdById: actor.userId } }] }],
  };
}
function scopedFilter(actor: AccessScope, input: FilterInput, queue = false, skipStatus = false): Prisma.PaymentWhereInput {
  const f = filterInput.parse(input);
  if (f.site && !coversSites(actor, [f.site])) throw new Refused();
  return { AND: [visible(actor),
    ...(queue ? [{ status: { in: ["pending", "held"] as ("pending" | "held")[] } }] : []),
    ...(f.site ? [{ siteId: f.site }] : []),
    ...(f.subcontract ? [{ subcontract: f.subcontract === "unassigned" ? null : f.subcontract }] : []),
    ...(f.status && !skipStatus ? [{ status: f.status }] : []),
    ...(f.from || f.to ? [{ batch: { paymentDate: { ...(f.from ? { gte: day(f.from) } : {}), ...(f.to ? { lte: day(f.to) } : {}) } } }] : []),
    ...(f.q ? [{ OR: [{ id: { contains: f.q.replace(/^PAY-/i, "") } }, { supplier: { contains: f.q } }, { reference: { contains: f.q } }, { purpose: { contains: f.q } }, { batch: { createdByName: { contains: f.q } } }] }] : []),
  ] };
}
async function read(tx: Tx, actor: AccessScope, id: string) {
  const p = await tx.payment.findFirst({ where: { AND: [visible(actor), { id }] }, include: summaryInclude });
  if (!p) throw new Refused("Payment not found or outside your access.");
  return p;
}
async function lock(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM payment WHERE id = ${id} FOR UPDATE`;
}
function expectVersion(p: Loaded, version: number) {
  if (p.version !== version) throw new Refused("This payment changed. Reopen it from Payment History before trying again.");
}
async function advance(tx: Tx, p: Loaded, data: Prisma.PaymentUpdateManyMutationInput) {
  // The conditional write is a second line of defence against stale reads under MySQL isolation.
  const result=await tx.payment.updateMany({where:{id:p.id,version:p.version,status:p.status,deletedAt:null},data:{...data,version:{increment:1}}});
  if(result.count!==1)throw new Refused("This payment changed. Reopen it from Payment History.");
  return tx.payment.findUniqueOrThrow({where:{id:p.id},include:summaryInclude});
}
function snapshot(p: Loaded): Prisma.InputJsonValue {
  return { supplier: p.supplier, amount: p.amount?.toFixed(2) ?? null, siteId: p.siteId, subcontract: p.subcontract, purpose: p.purpose, reference: p.reference, invoiceId: p.invoiceRemoved ? null : p.invoices[0]?.id ?? null, status: p.status, version: p.version, directorRemarks: p.directorRemarks };
}
async function append(tx: Tx, actor: { userId: string | null; userName: string }, before: Loaded | null, after: Loaded, action: string, remark = "") {
  await tx.paymentEvent.create({ data: {
    paymentId: after.id, actorId: actor.userId ?? "", actorName: actor.userName, action,
    fromStatus: before?.status, toStatus: after.status, remark, before: before ? snapshot(before) : undefined, after: snapshot(after),
  } });
  await record(tx, { actor, action: `payment.${action}`, subjectType: "payment", subjectId: after.id, siteId: after.siteId ?? undefined, before: before ? snapshot(before) : undefined, after: snapshot(after) });
}
function versionView(p: Loaded) {
  return { id: p.id, version: p.version, invoice: !p.invoiceRemoved && p.invoices[0] ? { ...p.invoices[0], createdAt: p.invoices[0].createdAt.toISOString() } : null };
}
function view(p: Loaded, actor: AccessScope) {
  return {
    ...versionView(p), batchId: p.batch.id, date: p.batch.paymentDate.toISOString().slice(0,10), siteId: p.siteId,
    site: p.site?.name ?? "", subcontract: p.subcontract, supplier: p.supplier, amount: p.amount?.toFixed(2) ?? "", purpose: p.purpose, reference: p.reference,
    status: p.status, directorRemarks: p.directorRemarks, creator: p.batch.createdByName, submittedAt: p.submittedAt?.toISOString() ?? null,
    decidedAt: p.decidedAt?.toISOString() ?? null, decidedBy: p.decidedAt ? p.events[0]?.actorName ?? "" : "", canEdit: canEdit(actor, p), canDecide: directorAccess(actor) && actor.userId !== p.batch.createdById && (p.status === "pending" || p.status === "held"),
    canReopen: directorAccess(actor) && actor.userId !== p.batch.createdById && reopenable(p.status),
  };
}
export type PaymentView = ReturnType<typeof view>;
export type PaymentVersion = ReturnType<typeof versionView>;
async function checkSite(tx: Tx, actor: AccessScope, siteId: number | null) {
  if (siteId === null) return;
  if (!coversSites(actor, [siteId])) throw new Refused("You do not have access to that site.");
  const site = await tx.site.findUnique({ where: { id: siteId }, select: { active: true } });
  if (!site?.active) throw new Refused("Choose an active site.");
}

/** Batch and row UUIDs provided by the UI are idempotency keys, never authority. */
export async function saveDrafts(db: PrismaClient, actor: AccessScope, raw: SaveInput) {
  requirePermission(actor, "payment.view"); requirePermission(actor, "payment.create");
  const input = saveInput.parse(raw);
  return db.$transaction(async tx => {
    let batch = await tx.paymentBatch.findUnique({ where: { id: input.batchId } });
    if (!batch) batch = await tx.paymentBatch.create({ data: { id: input.batchId, paymentDate: day(input.date), createdById: actor.userId, createdByName: actor.userName } });
    if (batch.createdById !== actor.userId || batch.paymentDate.toISOString().slice(0,10) !== input.date) throw new Refused("This group is not yours or its saved date cannot change.");
    await tx.$queryRaw`SELECT id FROM payment_batch WHERE id = ${batch.id} FOR UPDATE`;
    const saved: PaymentVersion[] = [];
    for (const [position, row] of input.rows.entries()) {
      await checkSite(tx, actor, row.siteId);
      const amount = row.amount === "" ? null : rupees(toPaise(row.amount)!);
      const data = { siteId: row.siteId, subcontract: row.subcontract, supplier: row.supplier, amount, purpose: row.purpose, reference: row.reference };
      const found = await tx.payment.findUnique({ where: { id: row.id }, select: { id: true } });
      const existing = found ? await (async () => { await lock(tx, row.id); return read(tx, actor, row.id); })() : null;
      if (existing) {
        if (!canEdit(actor, existing) || existing.batchId !== batch.id || row.version === null) throw new Refused("Only your editable payments can be saved.");
        expectVersion(existing, row.version);
        if (existing.siteId !== null && existing.siteId !== row.siteId) throw new Refused("A saved payment cannot change sites. Discard a draft and start a new row if needed.");
        if (existing.status === "clarification") {
          const issue=submissionError(data);
          if(issue)throw new Refused(issue);
        }
        const changed = await advance(tx,existing,data);
        await append(tx, actor, existing, changed, existing.status === "clarification" ? "correction_saved" : "draft_saved");
        saved.push(versionView(changed));
      } else {
        if (row.version !== null) throw new Refused("Payment no longer exists.");
        const created = await tx.payment.create({ data: { id: row.id, batchId: batch.id, position, ...data }, include: summaryInclude });
        await append(tx, actor, null, created, "draft_created");
        saved.push(versionView(created));
      }
    }
    return saved;
  }, { timeout: 30_000 });
}

export interface ValidatedInvoice { filename: string; contentType: "image/jpeg" | "image/png" | "application/pdf"; bytes: Uint8Array<ArrayBuffer>; sha256: string }

export async function attachInvoice(db: PrismaClient, actor: AccessScope, raw: { id: string; version: number }, invoice: ValidatedInvoice) {
  requirePermission(actor, "payment.view"); requirePermission(actor, "payment.create");
  const input = rowVersionInput.parse(raw);
  if (!invoice.bytes.length || invoice.bytes.length > MAX_INVOICE_BYTES || !["image/jpeg","image/png","application/pdf"].includes(invoice.contentType)) throw new Refused("Choose a valid invoice up to 5 MB.");
  return db.$transaction(async tx => {
    await lock(tx, input.id);
    const p = await read(tx, actor, input.id);
    if (!canEdit(actor, p)) throw new Refused("Only your editable payments can receive invoices.");
    expectVersion(p, input.version);
    await tx.paymentInvoice.create({ data: {
      paymentId: p.id, revision: (p.invoices[0]?.revision ?? 0) + 1, filename: invoice.filename, contentType: invoice.contentType,
      size: invoice.bytes.length, bytes: invoice.bytes, sha256: invoice.sha256, uploadedBy: actor.userId,
    } });
    const updated = await advance(tx,p,{invoiceRemoved:false});
    await append(tx, actor, p, updated, "invoice_attached");
    return versionView(updated);
  }, { timeout: 30_000 });
}

export async function removeInvoice(db: PrismaClient, actor: AccessScope, raw: {id:string; version:number}) {
  requirePermission(actor,"payment.view"); requirePermission(actor,"payment.create");
  const input=rowVersionInput.parse(raw);
  return db.$transaction(async tx=>{
    await lock(tx,input.id);
    const p=await read(tx,actor,input.id);
    if(!canEdit(actor,p))throw new Refused("Only your editable payments can change invoices.");
    expectVersion(p,input.version);
    if(p.invoiceRemoved || !p.invoices.length)return versionView(p);
    const updated=await advance(tx,p,{invoiceRemoved:true});
    await append(tx,actor,p,updated,"invoice_removed");
    return versionView(updated);
  });
}

async function notifyDirectors(tx: Tx, actor: AccessScope, p: Loaded, message: string) {
  if (p.siteId === null) return;
  const recipients = await tx.user.findMany({ where: { active: true, id: { not: actor.userId }, role: { name: DIRECTOR, permissions: { some: { permission: "payment.approve" } } }, OR: [{ allSites: true }, { sites: { some: { siteId: p.siteId } } }] }, select: { id: true } });
  if (recipients.length) await tx.paymentNotification.createMany({ data: recipients.map(r => ({ recipientId: r.id, paymentId: p.id, message })) });
}
export async function submitPayments(db: PrismaClient, actor: AccessScope, raw: SubmitInput) {
  requirePermission(actor, "payment.view"); requirePermission(actor, "payment.create");
  const input = submitInput.parse(raw);
  return db.$transaction(async tx => {
    // Lock in the same order in every transaction.
    for (const row of [...input.rows].sort((a,b) => a.id.localeCompare(b.id))) await lock(tx, row.id);
    const payments = await Promise.all(input.rows.map(row => read(tx, actor, row.id)));
    for (const [i,p] of payments.entries()) {
      if (!canEdit(actor,p)) throw new Refused("Only your drafts or clarification requests can be submitted.");
      expectVersion(p,input.rows[i].version);
      await checkSite(tx,actor,p.siteId);
      const issue = submissionError({ supplier:p.supplier, amount:p.amount?.toFixed(2) ?? null, siteId:p.siteId, subcontract:p.subcontract, purpose:p.purpose });
      if (issue) throw new Refused(`Payment ${i+1}: ${issue}`);
      if (p.status === "clarification" && !input.response) throw new Refused("Enter your response to the Director's clarification.");
    }
    for (const p of payments) {
      const updated = await advance(tx,p,{status:"pending",submittedAt:new Date(),decidedAt:null,directorRemarks:""});
      const action = p.status === "clarification" ? "resubmitted" : "submitted";
      await append(tx,actor,p,updated,action,p.status === "clarification" ? input.response : "");
      await notifyDirectors(tx,actor,updated,`${p.supplier}: payment ${action} for approval.`);
    }
    return payments.length;
  }, { timeout: 30_000 });
}
export async function decidePayment(db: PrismaClient, actor: AccessScope, raw: DecisionInput) {
  requireDirector(actor);
  const input = decisionInput.parse(raw);
  return db.$transaction(async tx => {
    await lock(tx,input.id);
    const p = await read(tx,actor,input.id);
    if (p.batch.createdById === actor.userId) throw new Refused("You cannot approve or decide your own payment.");
    expectVersion(p,input.version);
    const issue = decisionError(p.status,input.decision,input.remark);
    if (issue) throw new Refused(issue);
    const updated = await advance(tx,p,{status:input.decision,directorRemarks:input.remark,decidedAt:new Date()});
    await append(tx,actor,p,updated,input.decision,input.remark);
    await tx.paymentNotification.create({data:{recipientId:p.batch.createdById,paymentId:p.id,message:`${p.supplier}: ${reopenable(p.status) ? "approval withdrawn, " : ""}${input.decision === "held" ? "on hold" : input.decision}.${input.remark ? " " + input.remark : ""}`.slice(0,1100)}});
  });
}

export async function discardDraft(db: PrismaClient, actor: AccessScope, raw: { id: string; version: number }) {
  requirePermission(actor,"payment.view"); requirePermission(actor,"payment.create");
  const input = rowVersionInput.parse(raw);
  await db.$transaction(async tx => {
    await lock(tx,input.id);
    const p = await read(tx,actor,input.id);
    if (!canEdit(actor,p) || p.status !== "draft") throw new Refused("Only your drafts may be discarded.");
    expectVersion(p,input.version);
    const updated=await advance(tx,p,{deletedAt:new Date()});
    await append(tx,actor,p,updated,"draft_discarded");
  });
}

// For an entry made by mistake or as a test: scripts/admin.ts, by someone with access to the server. Not reachable from the web.
const CONSOLE = { userId: null, userName: "Server console" };
export async function findByCode(db: PrismaClient | Tx, code: string) {
  const start = /^(?:PAY-)?([0-9a-f]{8})$/i.exec(code.trim())?.[1].toLowerCase();
  if (!start) throw new Refused("Enter the payment code as shown in Payment History, for example PAY-1A2B3C4D.");
  const found = await db.payment.findMany({ where: { id: { startsWith: start }, deletedAt: null }, include: summaryInclude, take: 2 });
  if (found.length !== 1) throw new Refused(found.length ? "More than one payment has that code. Nothing was removed." : "No payment has that code.");
  const [p] = found;
  return { id: p.id, version: p.version, supplier: p.supplier, amount: p.amount?.toFixed(2) ?? null, site: p.site?.name ?? "No site", date: p.batch.paymentDate.toISOString().slice(0,10), status: p.status, creator: p.batch.createdByName };
}
/** Takes one payment off every screen, total and export. Its row and history stay in the database as evidence. */
export async function removePayment(db: PrismaClient, raw: { id: string; version: number }) {
  const input = rowVersionInput.parse(raw);
  await db.$transaction(async tx => {
    await lock(tx,input.id);
    const p = await tx.payment.findFirst({ where: { id: input.id, deletedAt: null }, include: summaryInclude });
    if (!p) throw new Refused("No payment has that code.");
    expectVersion(p,input.version);
    await append(tx,CONSOLE,p,await advance(tx,p,{deletedAt:new Date()}),"removed");
  });
}

/** Only these columns can be sorted on; the words come from a fixed list, never into a query. */
function chosenOrder(sort: string): Prisma.PaymentOrderByWithRelationInput[] {
  const [column, way] = sort.split("_") as [string, "asc" | "desc"];
  if (column === "date") return [{ batch: { paymentDate: way } }];
  if (column === "supplier") return [{ supplier: way }];
  if (column === "amount") return [{ amount: way }];
  if (column === "site") return [{ site: { name: way } }];
  if (column === "status") return [{ status: way }];
  return [];
}
export async function listPayments(db: PrismaClient, actor: AccessScope, raw: FilterInput, queue = false) {
  requirePermission(actor,"payment.view");
  if (queue) requireDirector(actor);
  const f = filterInput.parse(raw), where = scopedFilter(actor,f,queue), pageSize=25;
  // Carry older pending/held payments forward before today's requests. History stays newest first.
  const direction = queue ? "asc" : "desc";
  const [list,count,totals] = await Promise.all([
    db.payment.findMany({where,include:summaryInclude,orderBy:[...chosenOrder(f.sort),{batch:{paymentDate:direction}},{createdAt:direction},{id:direction}],skip:(f.page-1)*pageSize,take:pageSize}),
    db.payment.count({where}),
    db.payment.groupBy({by:["status"],where:scopedFilter(actor,f,false,true),_count:{_all:true},_sum:{amount:true}}),
  ]);
  return { rows:list.map(p=>view(p,actor)), count, pageSize, filters:f, summary:PAYMENT_STATUSES.map(status=>{const v=totals.find(t=>t.status===status);return {status,count:v?._count._all??0,amount:v?._sum.amount?.toFixed(2)??"0.00"};}) };
}
/** What the analytics page adds up: the same payments this person may list, without drafts. */
export async function paymentRows(db: PrismaClient, actor: AccessScope, siteId?: number, period = paymentPeriod(indianToday())): Promise<InsightRow[]> {
  requirePermission(actor,"payment.view");
  const since = new Date(Math.min(day(period.from).getTime(), day(period.to).getTime() - 13 * 86_400_000));
  const list = await db.payment.findMany({
    where: { AND: [scopedFilter(actor,{ site: siteId }), { status: { not: "draft" } }, { OR: [{ batch: { paymentDate: { gte: since } } }, { status: { in: ["pending","held","clarification"] } }] }] },
    select: { amount: true, status: true, supplier: true, submittedAt: true, decidedAt: true, site: { select: { name: true } }, batch: { select: { paymentDate: true } } },
  });
  return list.map(p => ({ date: p.batch.paymentDate.toISOString().slice(0,10), amount: p.amount?.toFixed(2) ?? "0", status: p.status, supplier: p.supplier, site: p.site?.name ?? "No site", submittedAt: p.submittedAt, decidedAt: p.decidedAt }));
}

export async function getPayment(db: PrismaClient, actor: AccessScope, id: string) {
  requirePermission(actor,"payment.view");
  const p = await read(db,actor,idInput.parse(id));
  const [events,invoices]=await Promise.all([
    db.paymentEvent.findMany({where:{paymentId:p.id},orderBy:{id:"asc"},select:{id:true,action:true,actorName:true,fromStatus:true,toStatus:true,remark:true,createdAt:true,before:true,after:true}}),
    db.paymentInvoice.findMany({where:{paymentId:p.id},select:invoiceMetadata,orderBy:{revision:"desc"}}),
  ]);
  return { payment:view(p,actor), events:events.map(e=>({...e,id:String(e.id),createdAt:e.createdAt.toISOString()})), invoices:invoices.map(i=>({...i,createdAt:i.createdAt.toISOString()})) };
}
export async function getInvoice(db: PrismaClient, actor: AccessScope, id: number) {
  requirePermission(actor,"payment.view");
  if (!Number.isSafeInteger(id) || id <= 0) throw new Refused();
  const invoice = await db.paymentInvoice.findFirst({where:{id,payment:visible(actor)},select:{filename:true,contentType:true,bytes:true,size:true}});
  if (!invoice) throw new Refused("Invoice not found or outside your access.");
  return invoice;
}
export async function notifications(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor,"payment.view");
  const where={recipientId:actor.userId,payment:visible(actor)};
  const [items,unread]=await Promise.all([db.paymentNotification.findMany({where,orderBy:{id:"desc"},take:50,select:{id:true,paymentId:true,message:true,readAt:true,createdAt:true}}),db.paymentNotification.count({where:{...where,readAt:null}})]);
  return {unread,items:items.map(n=>({...n,id:String(n.id),createdAt:n.createdAt.toISOString(),readAt:n.readAt?.toISOString()??null}))};
}
/** Figures for an alert about these notifications: everything now waiting for this Director, and the decisions among them. */
export async function alertTallies(db: PrismaClient, actor: AccessScope, ids: bigint[]) {
  requirePermission(actor,"payment.view");
  const unread=await db.paymentNotification.findMany({where:{id:{in:ids},recipientId:actor.userId,readAt:null,payment:visible(actor)},select:{paymentId:true,payment:{select:{status:true,batch:{select:{createdById:true}}}}}});
  const own=new Set(unread.filter(n=>n.payment.batch.createdById===actor.userId&&n.payment.status!=="pending").map(n=>n.paymentId));
  const asked=new Set(unread.filter(n=>n.payment.batch.createdById!==actor.userId&&n.payment.status==="pending").map(n=>n.paymentId));
  const waiting=asked.size&&directorAccess(actor)?await db.payment.count({where:{AND:[visible(actor),{status:"pending",batch:{createdById:{not:actor.userId}}}]}}):0;
  const only=(set:Set<string>,count:number)=>count===1?[...set][0]:null;
  return {waiting:{count:waiting,only:only(asked,waiting)},reviewed:{count:own.size,only:only(own,own.size)}};
}
export async function readNotifications(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor,"payment.view");
  await db.paymentNotification.updateMany({where:{recipientId:actor.userId,readAt:null,payment:visible(actor)},data:{readAt:new Date()}});
}

export async function exportPayments(db: PrismaClient, actor: AccessScope, raw: FilterInput) {
  requirePermission(actor,"payment.view"); requirePermission(actor,"payment.export");
  const where=scopedFilter(actor,raw);
  const list=await db.payment.findMany({where,include:summaryInclude,orderBy:[{batch:{paymentDate:"desc"}},{createdAt:"desc"}],take:5001});
  if (list.length>5000) throw new Refused("Narrow the dates or site to export at most 5,000 payments.");
  await record(db,{actor,action:"payment.exported",subjectType:"payment",subjectId:"history",after:{count:list.length}});
  return list.map(p=>view(p,actor));
}
