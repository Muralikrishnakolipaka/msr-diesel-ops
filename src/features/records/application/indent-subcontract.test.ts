import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import type { AccessScope } from "@/features/identity/domain/access";
import { SUBCONTRACTS, subcontractLabel } from "@/features/payments/domain/payment";
import { createIndents, listIndents } from "./records";

const actor: AccessScope = { userId: "requester", userName: "Requester", sites: [1], permissions: new Set(["indent.view","indent.create"]) };
const row = () => ({ id: randomUUID(), date: "2026-12-30", siteId: 1, description: "Filter", uom: "No", quantity: "2", supplier: "Supplier" });

function fixture() {
  const create = vi.fn().mockResolvedValue({});
  const audit = vi.fn().mockResolvedValue({});
  const findUnique = vi.fn().mockResolvedValue(null);
  const tx = { site: { findUnique: vi.fn().mockResolvedValue({ active: true }) }, indentItem: { create, findUnique }, auditLog: { create: audit } };
  const transaction = vi.fn(async (fn: (value: typeof tx) => Promise<unknown>) => fn(tx));
  return { db: { $transaction: transaction } as unknown as PrismaClient, create, audit, findUnique, transaction };
}

describe("Indent subcontractor", () => {
  it("persists and audits every valid shared Payments value", async () => {
    const {db,create,audit}=fixture();
    for (const subcontract of SUBCONTRACTS) await createIndents(db,actor,[{...row(),subcontract}]);
    expect(create.mock.calls.map(call=>call[0].data.subcontract)).toEqual([...SUBCONTRACTS]);
    expect(audit.mock.calls.map(call=>call[0].data.after.subcontract)).toEqual([...SUBCONTRACTS]);
  });
  it("rejects missing, blank or invalid choices without writing anything", async () => {
    const {db,transaction}=fixture();
    for(const subcontract of [undefined,null,"","Other","Rocktec","N/A"]) {
      await expect(createIndents(db,actor,[{...row(),subcontract}])).rejects.toThrow("Select a subcontractor.");
    }
    expect(transaction).not.toHaveBeenCalled();
  });
  it("does not silently accept the same row ID with a modified choice", async () => {
    const {db,create,findUnique}=fixture(), request={...row(),subcontract:"SMR"};
    await createIndents(db,actor,[request]);
    findUnique.mockResolvedValue(create.mock.calls[0][0].data);
    await createIndents(db,actor,[request]);
    expect(create).toHaveBeenCalledTimes(1);
    await expect(createIndents(db,actor,[{...request,subcontract:"MSR"}])).rejects.toThrow("Item already saved");
    expect(create).toHaveBeenCalledTimes(1);
  });
  it("retains unknown legacy values distinctly from owner requests in record details", async () => {
    const stored = [{id:"old",requestDate:new Date("2026-12-30"),site:{name:"Site A"},description:"Filter",uom:"No",quantity:"2",supplier:"Supplier",purchaseSupplier:null,purchaseDate:null,subcontract:null},{id:"new",requestDate:new Date("2026-12-30"),site:{name:"Site A"},description:"Filter",uom:"No",quantity:"2",supplier:"Supplier",purchaseSupplier:null,purchaseDate:null,subcontract:"MSR"}];
    const findMany=vi.fn().mockResolvedValue(stored);
    const db={indentItem:{findMany,count:vi.fn().mockResolvedValue(2)}} as unknown as PrismaClient;
    const result=await listIndents(db,actor,{});
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({select:expect.objectContaining({subcontract:true})}));
    expect(result.rows.map(r=>subcontractLabel(r.subcontract,"Not set"))).toEqual(["Not set","N/A"]);
  });
});
