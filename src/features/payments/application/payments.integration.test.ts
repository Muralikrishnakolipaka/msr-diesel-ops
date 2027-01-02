import { randomUUID } from "node:crypto";
import { afterAll,beforeEach,describe,expect,it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { deleteUser } from "@/features/identity/application/users";
import { loadActor } from "@/features/identity/application/actor";
import { ALL_PERMISSIONS, SEEDED_ROLES } from "@/features/identity/domain/permissions";
import type { AccessScope } from "@/features/identity/domain/access";
import { attachInvoice, decidePayment, directorAccess, discardDraft, exportPayments, findByCode, getInvoice, getPayment, listPayments, notifications, paymentRows, readNotifications, removeInvoice, removePayment, saveDrafts, submitPayments } from "./payments";
import { validateInvoice } from "@/infrastructure/payment-invoice";
import type { SaveInput } from "./input";

const url=process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("Daily Payments · MySQL isolation and approval",()=>{
  const db=url?connect(url):null as never,owner=url?connect(process.env.TEST_MIGRATE_DATABASE_URL!):null as never;
  let a:number,b:number,user:AccessScope,director:AccessScope,other:AccessScope,admin:AccessScope;
  const date="2026-12-29";
  const row=(siteId:number,amount="12.10")=>({id:randomUUID(),version:null,siteId,subcontract:"MSR" as const,supplier:"Sample supplier",amount,purpose:"Parts",reference:"TEST"});
  const fixture=async(count=1,as=user,paymentDate=date)=>{
    const input:SaveInput={batchId:randomUUID(),date:paymentDate,rows:Array.from({length:count},()=>row(a))};
    const versions=await saveDrafts(db,as,input);
    const invoice=await validateInvoice("sample.pdf",new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF"));
    const attached=[];
    for(const version of versions)attached.push(await attachInvoice(db,as,version,invoice));
    return {input,attached};
  };
  const submitted=async(count=1,as=user,paymentDate=date)=>{
    const x=await fixture(count,as,paymentDate);await submitPayments(db,as,{rows:x.attached,response:""});
    return Promise.all(x.attached.map(r=>getPayment(db,as,r.id).then(x=>x.payment)));
  };
  beforeEach(async()=>{
    await emptyTestDatabase(owner);
    a=(await db.site.create({data:{name:"Site A",code:"A1"}})).id;
    b=(await db.site.create({data:{name:"Site B",code:"B1"}})).id;
    const roles:Record<string,number>={};
    for(const name of ["Administrator","Director","Payment user"])roles[name]=(await db.role.create({data:{name,isSystem:true,permissions:{create:SEEDED_ROLES[name].map(permission=>({permission}))}}})).id;
    const make=async(name:string,role:string,siteId:number,phone:string,allSites=false)=>{
      await db.user.create({data:{id:name,name,email:name+"@mobile.invalid",phoneNumber:phone,roleId:roles[role],allSites,sites:{create:allSites?[]:[{siteId}]}}});
      return (await loadActor(db,name))!.scope;
    };
    user=await make("tester","Payment user",a,"+919000000001");
    director=await make("director","Director",a,"+919000000002");
    other=await make("other","Payment user",b,"+919000000003");
    admin=await make("admin","Administrator",a,"+919000000004",true);
  });
  afterAll(async()=>{await db.$disconnect();await owner.$disconnect();});
  it("preserves payments, approvals, invoices and exports after deleting their creator and director", async () => {
    const [payment] = await submitted();
    await decidePayment(db, director, {id:payment.id,version:payment.version,decision:"approved",remark:""});
    const before = await exportPayments(db, admin, {});
    const invoiceCount = await db.paymentInvoice.count();
    const eventCount = await db.paymentEvent.count();
    const notificationCount = await db.paymentNotification.count();
    await deleteUser(db, admin, user.userId);
    await deleteUser(db, admin, director.userId);
    expect(await loadActor(db, user.userId)).toBeNull();
    expect(await loadActor(db, director.userId)).toBeNull();
    expect(await exportPayments(db, admin, {})).toEqual(before);
    expect(await db.paymentInvoice.count()).toBe(invoiceCount);
    expect(await db.paymentEvent.count()).toBe(eventCount);
    expect(await db.paymentNotification.count()).toBe(notificationCount);
  });

  it("filters subcontracts, retains removed invoice history and accepts a replacement",async()=>{
    const {attached}=await fixture();
    const previous=attached[0],removed=await removeInvoice(db,user,previous);
    expect(removed.invoice).toBeNull();
    expect((await getPayment(db,user,previous.id)).invoices).toHaveLength(1);
    expect((await listPayments(db,user,{subcontract:"MSR"})).count).toBe(1);
    expect((await listPayments(db,user,{subcontract:"Balaji"})).count).toBe(0);
    const invoice=await validateInvoice("replacement.pdf",new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF"));
    const replacement=await attachInvoice(db,user,removed,invoice);
    expect(replacement.invoice?.revision).toBe(2);
    await submitPayments(db,user,{rows:[replacement],response:""});
    await expect(removeInvoice(db,user,replacement)).rejects.toThrow("editable");
  });
  it("preserves direct owner and legacy subcontract codes across filters, approvals and totals",async()=>{
    const entries = [
      {...row(a,"10"),subcontract:"MSR" as const},
      {...row(a,"20"),subcontract:"Rockteck" as const},
      {...row(a,"30"),subcontract:"SMR" as const},
      {...row(a,"40"),subcontract:"Balaji" as const},
    ];
    const saved=await saveDrafts(db,user,{batchId:randomUUID(),date,rows:entries});
    const invoice=await validateInvoice("sample.pdf",new TextEncoder().encode("%PDF-1.7\n%%EOF"));
    const attached=await Promise.all(saved.map(r=>attachInvoice(db,user,r,invoice)));
    await submitPayments(db,user,{rows:attached,response:""});
    await saveDrafts(db,user,{batchId:randomUUID(),date,rows:[{...row(a,"5"),subcontract:null}]});
    for(const entry of entries){
      const filtered=await listPayments(db,director,{subcontract:entry.subcontract});
      expect(filtered.rows.map(p=>p.id)).toEqual([entry.id]);
      expect(filtered.rows[0].subcontract).toBe(entry.subcontract);
    }
    expect((await listPayments(db,user,{subcontract:"unassigned"})).rows.map(p=>p.subcontract)).toEqual([null]);
    expect((await listPayments(db,director,{})).summary.find(s=>s.status==="pending")?.amount).toBe("100.00");
    const direct=(await listPayments(db,director,{subcontract:"MSR"})).rows[0];
    await decidePayment(db,director,{id:direct.id,version:direct.version,decision:"approved",remark:""});
    expect((await exportPayments(db,user,{subcontract:"MSR"})).map(p=>[p.subcontract,p.amount,p.status])).toEqual([["MSR","10.00","approved"]]);
    expect((await db.payment.findUniqueOrThrow({where:{id:direct.id}})).subcontract).toBe("MSR");
  });
  it("saves incomplete drafts, does not expose them to other users, and refuses incomplete submission",async()=>{
    const rows=[{...row(a),supplier:"",amount:"",purpose:""}];
    const saved=await saveDrafts(db,user,{batchId:randomUUID(),date,rows});
    expect((await listPayments(db,user,{})).count).toBe(1);
    expect((await listPayments(db,director,{})).count).toBe(0);
    await expect(getPayment(db,other,saved[0].id)).rejects.toThrow("access");
    await expect(submitPayments(db,user,{rows:saved,response:""})).rejects.toThrow("supplier");
  });
  it("sorts the whole list by a chosen column, and refuses any other", async()=>{
    await saveDrafts(db,user,{batchId:randomUUID(),date,rows:[row(a,"20"),row(a,"100"),row(a,"3")]});
    expect((await listPayments(db,user,{sort:"amount_asc"})).rows.map(r=>r.amount)).toEqual(["3.00","20.00","100.00"]);
    expect((await listPayments(db,user,{sort:"amount_desc"})).rows.map(r=>r.amount)).toEqual(["100.00","20.00","3.00"]);
    await expect(listPayments(db,user,{sort:"reference" as never})).rejects.toThrow();
  });
  it("gives analytics only the submitted payments of the sites a person may see", async()=>{
    await saveDrafts(db,user,{batchId:randomUUID(),date,rows:[row(a)]});
    await submitted();
    expect((await paymentRows(db,director)).map(r=>r.status)).toEqual(["pending"]);
    expect(await paymentRows(db,other)).toEqual([]);
    await expect(paymentRows(db,director,b)).rejects.toThrow();
    await expect(paymentRows(db,{...director,permissions:new Set()})).rejects.toThrow();
  });
  it("stores grouped rupee amounts as exact decimals and totals the submitted payments",async()=>{
    const input:SaveInput={batchId:randomUUID(),date,rows:[row(a,"2,10,200"),row(a,"26,400.25")]};
    const saved=await saveDrafts(db,user,input);
    const invoice=await validateInvoice("sample.pdf",new TextEncoder().encode("%PDF-1.7\n%%EOF"));
    const attached=await Promise.all(saved.map(r=>attachInvoice(db,user,r,invoice)));
    await submitPayments(db,user,{rows:attached,response:""});
    expect((await getPayment(db,user,saved[0].id)).payment.amount).toBe("210200.00");
    expect((await getPayment(db,user,saved[1].id)).payment.amount).toBe("26400.25");
    expect((await listPayments(db,director,{})).summary.find(s=>s.status==="pending")?.amount).toBe("236600.25");
  });
  it("carries earlier pending and held payments into the queue, oldest first, without changing history order",async()=>{
    const [today]=await submitted();
    const [yesterday]=await submitted(1,user,"2026-12-28");
    const [held,approved]=await submitted(2,user,"2026-12-27");
    await decidePayment(db,director,{id:held.id,version:held.version,decision:"held",remark:"Awaiting confirmation"});
    await decidePayment(db,director,{id:approved.id,version:approved.version,decision:"approved",remark:""});
    const queue=await listPayments(db,director,{},true);
    expect(queue.rows.map(p=>p.id)).toEqual([held.id,yesterday.id,today.id]);
    expect(queue.count).toBe(3);
    const onlyToday=await listPayments(db,director,{from:date,to:date},true);
    expect(onlyToday.rows.map(p=>p.id)).toEqual([today.id]);
    expect((await listPayments(db,director,{})).rows.map(p=>p.date)).toEqual([date,"2026-12-28","2026-12-27","2026-12-27"]);
  });
  it("reviews individual payments, enforces remarks, versions, creator correction and approval lock",async()=>{
    const [p,q,r]=await submitted(3);
    expect((await listPayments(db,director,{},true)).count).toBe(3);
    expect((await notifications(db,director)).unread).toBe(3);
    await decidePayment(db,director,{id:p.id,version:p.version,decision:"approved",remark:""});
    await expect(decidePayment(db,director,{id:q.id,version:q.version,decision:"held",remark:""})).rejects.toThrow("remarks");
    await decidePayment(db,director,{id:q.id,version:q.version,decision:"held",remark:"Wait for confirmation"});
    await decidePayment(db,director,{id:r.id,version:r.version,decision:"clarification",remark:"Correct invoice"});
    const x=(await getPayment(db,user,r.id)).payment;
    const [corrected]=await saveDrafts(db,user,{batchId:x.batchId,date,rows:[{id:x.id,version:x.version,siteId:a,subcontract:"MSR" as const,supplier:x.supplier,amount:"13.20",purpose:x.purpose,reference:"Corrected"}]});
    const invoice=await validateInvoice("corrected.pdf",new TextEncoder().encode("%PDF-1.7\n%%EOF"));
    const newer=await attachInvoice(db,user,corrected,invoice);
    await expect(submitPayments(db,user,{rows:[newer],response:""})).rejects.toThrow("response");
    await submitPayments(db,user,{rows:[newer],response:"Invoice corrected"});
    const result=await getPayment(db,user,r.id);
    expect(result.payment.status).toBe("pending");expect(result.invoices).toHaveLength(2);
    expect(result.events.map(e=>e.action)).toEqual(["draft_created","invoice_attached","submitted","clarification","correction_saved","invoice_attached","resubmitted"]);
    expect((await getPayment(db,user,p.id)).payment.canEdit).toBe(false);
    await expect(saveDrafts(db,user,{batchId:p.batchId,date,rows:[{id:p.id,version:p.version+1,siteId:a,subcontract:"MSR" as const,supplier:"Change",amount:"1",purpose:"Parts",reference:""}]})).rejects.toThrow("editable");
    await expect(attachInvoice(db,user,{id:p.id,version:p.version+1},invoice)).rejects.toThrow("editable");
    expect((await listPayments(db,director,{},true)).count).toBe(2);
    expect((await notifications(db,user)).unread).toBe(3);
    await readNotifications(db,user);expect((await notifications(db,user)).unread).toBe(0);
  });
  it("refuses wrong sites, non-Director decisions, self-decisions, and unauthorized invoice/export access",async()=>{
    const [p]=await submitted();
    expect(directorAccess(admin)).toBe(false);expect(directorAccess(director)).toBe(true);
    await expect(decidePayment(db,admin,{id:p.id,version:p.version,decision:"approved",remark:""})).rejects.toThrow("Director");
    await expect(decidePayment(db,user,{id:p.id,version:p.version,decision:"approved",remark:""})).rejects.toThrow("Director");
    const wrongDirector={...director,sites:[b]};
    await expect(decidePayment(db,wrongDirector,{id:p.id,version:p.version,decision:"approved",remark:""})).rejects.toThrow("access");
    await expect(getInvoice(db,other,p.invoice!.id)).rejects.toThrow("access");
    await expect(exportPayments(db,other,{site:a})).rejects.toThrow();
    expect((await listPayments(db,other,{})).rows).toHaveLength(0);
    await expect(saveDrafts(db,user,{batchId:randomUUID(),date,rows:[row(b)]})).rejects.toThrow("site");
    const creator={...director,permissions:new Set(ALL_PERMISSIONS)};
    const [self]=await submitted(1,creator);
    await expect(decidePayment(db,creator,{id:self.id,version:self.version,decision:"approved",remark:""})).rejects.toThrow("own");
  });
  it("submits and approves a payment that has no invoice",async()=>{
    const saved=await saveDrafts(db,user,{batchId:randomUUID(),date,rows:[row(a)]});
    await submitPayments(db,user,{rows:saved,response:""});
    const {payment}=await getPayment(db,director,saved[0].id);
    expect([payment.status,payment.invoice]).toEqual(["pending",null]);
    await decidePayment(db,director,{id:payment.id,version:payment.version,decision:"approved",remark:""});
  });
  it("lets only a Director withdraw an approval, with a reason, and keeps both decisions in history",async()=>{
    const [p]=await submitted();
    await decidePayment(db,director,{id:p.id,version:p.version,decision:"approved",remark:""});
    const approved=(await getPayment(db,director,p.id)).payment;
    expect([approved.canReopen,approved.canDecide]).toEqual([true,false]);
    for(const actor of [user,admin]){
      expect((await getPayment(db,actor,p.id)).payment.canReopen).toBe(false);
      await expect(decidePayment(db,actor,{id:p.id,version:approved.version,decision:"held",remark:"Wrong"})).rejects.toThrow("Director");
    }
    await expect(decidePayment(db,{...director,sites:[b]},{id:p.id,version:approved.version,decision:"held",remark:"Wrong"})).rejects.toThrow("access");
    await expect(decidePayment(db,director,{id:p.id,version:approved.version,decision:"held",remark:" "})).rejects.toThrow("remarks");
    await decidePayment(db,director,{id:p.id,version:approved.version,decision:"clarification",remark:"Amount is wrong"});
    const after=await getPayment(db,user,p.id);
    expect([after.payment.status,after.payment.canEdit]).toEqual(["clarification",true]);
    expect(after.events.slice(-2).map(e=>[e.action,e.fromStatus,e.remark])).toEqual([["approved","pending",""],["clarification","approved","Amount is wrong"]]);
    expect((await listPayments(db,director,{})).summary.find(s=>s.status==="approved")?.count).toBe(0);
    expect((await notifications(db,user)).items[0].message).toContain("approval withdrawn");
    const own={...director,permissions:new Set(ALL_PERMISSIONS)},[self]=await submitted(1,own);
    await db.payment.update({where:{id:self.id},data:{status:"approved"}});
    await expect(decidePayment(db,own,{id:self.id,version:self.version,decision:"held",remark:"Mine"})).rejects.toThrow("own");
  });
  it("removes one payment by its code from every list and total, and keeps its record",async()=>{
    const [test,real]=await submitted(2);
    await decidePayment(db,director,{id:test.id,version:test.version,decision:"approved",remark:""});
    const found=await findByCode(db,"PAY-"+test.id.slice(0,8).toUpperCase());
    expect(found).toMatchObject({id:test.id,supplier:"Sample supplier",amount:"12.10",status:"approved"});
    await expect(findByCode(db,"PAY-")).rejects.toThrow("code");
    await expect(removePayment(db,{id:found.id,version:found.version-1})).rejects.toThrow("changed");
    await removePayment(db,found);
    expect((await listPayments(db,user,{})).rows.map(p=>p.id)).toEqual([real.id]);
    expect((await exportPayments(db,user,{})).map(p=>p.id)).toEqual([real.id]);
    expect((await paymentRows(db,director)).length).toBe(1);
    expect((await notifications(db,user)).items).toEqual([]);
    await expect(getPayment(db,director,test.id)).rejects.toThrow("access");
    await expect(findByCode(db,test.id.slice(0,8))).rejects.toThrow("No payment");
    expect(await db.auditLog.count({where:{action:"payment.removed",subjectId:test.id,actorName:"Server console"}})).toBe(1);
    expect(await db.paymentInvoice.count({where:{paymentId:test.id}})).toBe(1);
  });
  it("does not double-decide a payment when concurrent requests use one version",async()=>{
    const [p]=await submitted();
    const results=await Promise.allSettled([decidePayment(db,director,{id:p.id,version:p.version,decision:"approved",remark:""}),decidePayment(db,director,{id:p.id,version:p.version,decision:"held",remark:"Check"})]);
    expect(results.filter(r=>r.status==="fulfilled")).toHaveLength(1);
    expect((await getPayment(db,director,p.id)).events.filter(e=>["approved","held"].includes(e.action))).toHaveLength(1);
  });
  it("keeps immutable invoice/event grants, exact summary totals and soft-discard history",async()=>{
    const [p,q]=await submitted(2);
    const summary=(await listPayments(db,director,{})).summary.find(s=>s.status==="pending");
    expect(summary?.amount).toBe("24.20");
    expect((await exportPayments(db,user,{})).length).toBe(2);
    expect((await getInvoice(db,user,p.invoice!.id)).size).toBeGreaterThan(0);
    await expect(db.paymentInvoice.update({where:{id:p.invoice!.id},data:{filename:"change.pdf"}})).rejects.toThrow();
    await expect(db.paymentEvent.updateMany({where:{paymentId:q.id},data:{remark:"changed"}})).rejects.toThrow();
    const x=await fixture();await discardDraft(db,user,x.attached[0]);
    expect(await db.payment.count({where:{id:x.attached[0].id,deletedAt:{not:null}}})).toBe(1);
    await expect(getPayment(db,user,x.attached[0].id)).rejects.toThrow("access");
  });
});
