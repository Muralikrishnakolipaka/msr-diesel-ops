import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PaymentEntry } from "./entry";
import type { PaymentView } from "@/features/payments/application/payments";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ discard: vi.fn(), savePaymentDrafts: vi.fn(), submitPaymentRows: vi.fn() }));

describe("payment entry", () => {
  it("renders the approved field order, mobile upload controls and submission actions", () => {
    const html = renderToStaticMarkup(<PaymentEntry sites={[{ id: 1, name: "Test site" }]} initialDate="2026-12-29" batchId="batch" firstId="first" editing={null} />);
    const fields = ["Supplier", "Amount", "Site", "Subcontract", "Purpose", "Reference", "Upload invoice"].map(name => html.indexOf(`aria-label="${name}, payment 1"`));
    expect(fields.every((index, i) => index >= 0 && (i === 0 || index > fields[i - 1]))).toBe(true);
    const select = html.match(/<select aria-label="Subcontract, payment 1"[^>]*>(.*?)<\/select>/)?.[1] ?? "";
    expect([...select.matchAll(/<option[^>]*>(.*?)<\/option>/g)].map(m=>m[1])).toEqual(["Select","SMR","Rocktec","Balaji","N/A"]);
    expect(select).toContain('<option value="Rockteck">Rocktec</option>');
    expect(select).toContain('<option value="MSR">N/A</option>');
    expect(html).toContain('capture="environment"');
    expect(html).toContain("application/pdf");
    expect(html).toContain("Add Payment");
    expect(html).toContain("Grand total");
    expect(html).toContain("Save Draft");
    expect(html).toContain("Submit for Approval");
  });
  it("preselects the same stored value with the new label when editing an existing payment", () => {
    const payment:PaymentView={id:"payment",version:1,batchId:"batch",date:"2026-12-29",siteId:1,site:"Test site",subcontract:"MSR",supplier:"Test supplier",amount:"20.00",purpose:"Parts",reference:"",invoice:null,status:"draft",creator:"Test",submittedAt:null,decidedAt:null,decidedBy:"",directorRemarks:"",canEdit:true,canDecide:false,canReopen:false};
    for(const [subcontract,label] of [["MSR","N/A"],["Rockteck","Rocktec"]] as const){
      const html=renderToStaticMarkup(<PaymentEntry sites={[{id:1,name:"Test site"}]} initialDate={payment.date} batchId={payment.batchId} firstId={payment.id} editing={{...payment,subcontract}} />);
      expect(html).toContain(`<option value="${subcontract}" selected="">${label}</option>`);
    }
  });
});
