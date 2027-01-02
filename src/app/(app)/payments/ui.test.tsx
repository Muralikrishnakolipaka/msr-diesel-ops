import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PaymentView } from "@/features/payments/application/payments";
import { PaymentList } from "./ui";
import type { ComponentProps } from "react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ decide: vi.fn() }));

const payment: PaymentView = {
  id: "test-payment-01", version: 2, batchId: "test-batch", date: "2026-12-29", siteId: 1,
  site: "Test site", subcontract: "MSR", supplier: "Sample supplier", amount: "210200.00", purpose: "Parts",
  reference: "Invoice 100", status: "pending", directorRemarks: "", creator: "Test creator",
  submittedAt: "2026-12-29T00:00:00.000Z", decidedAt: null, decidedBy: "",
  canEdit: false, canDecide: true, canReopen: false,
  invoice: { id: 1, revision: 1, filename: "bill.pdf", contentType: "application/pdf", size: 99, sha256: "test", createdAt: "2026-12-29T00:00:00.000Z" },
};
const summary: ComponentProps<typeof PaymentList>["list"]["summary"] = [
  { status: "draft", count: 1, amount: "500.00" },
  { status: "pending", count: 2, amount: "30000.00" },
  { status: "approved", count: 6, amount: "391039.00" },
  { status: "held", count: 1, amount: "16000.00" },
  { status: "clarification", count: 0, amount: "0.00" },
];
const render = (p: PaymentView, queue = true, page = 1, filters: Partial<ComponentProps<typeof PaymentList>["list"]["filters"]> = {}, cards = summary) => renderToStaticMarkup(
  <PaymentList list={{ rows: [p], count: page === 1 ? 1 : 21, pageSize: 20, summary: cards, filters: { q: "", site: 0, status: "", from: "", to: "", page, ...filters } }} sites={[{ id: 1, name: "Test site" }]} queue={queue} canExport />,
);

describe("Director approval controls", () => {
  it("shows four compact Director summaries in priority order and leaves drafts in History", () => {
    const html = render(payment);
    expect(html).toContain('class="pay-summary pay-summary--director"');
    expect([...html.matchAll(/pay-summary-card--(\w+)/g)].map(m => m[1])).toEqual(["pending", "held", "approved", "clarification"]);
    expect(html.match(/class="pay-summary-top"/g)).toHaveLength(4);
    expect(html).toContain("₹3,91,039.00");
    expect(html).toContain("₹30,000.00");
    expect(html).toContain("₹16,000.00");
    expect(html).not.toContain("pay-summary-card--draft");
    const history = render({ ...payment, status: "draft", canEdit: true, canDecide: false }, false);
    expect(history).toContain("pay-summary-card--draft");
    expect(history).toContain("Edit draft");
    expect(history).not.toContain("pay-summary--director");
  });

  it("collapses only Director mobile filters, retaining the single GET form and all-date context", () => {
    const html = render(payment);
    expect(html).toContain('class="pay-queue-filters" data-open="false"');
    expect(html).toContain('aria-label="Search and filters" aria-expanded="false"');
    expect(html).toContain("Pending &amp; Hold · All sites · All dates");
    expect(html).toContain('class="pay-queue-count">1 payment</span>');
    expect(html.match(/class="form pay-filters"/g)).toHaveLength(1);
    expect(html).toContain('action="/payments"');
    expect(html).not.toMatch(/method="post"/i);
    expect(html).toContain('name="from" value=""');
    expect(html).toContain('name="to" value=""');
    expect(render(payment, false)).not.toContain('class="pay-queue-filters"');
  });

  it("renders the direct owner and corrected subcontract labels across both layouts and filters",()=>{
    const html=render(payment,true,1,{subcontract:"MSR"});
    expect(html).toContain('name="subcontract"');
    expect(html).toContain('value="unassigned"');
    expect(html).toContain("All sites · N/A · All dates");
    expect(html).toContain('<option value="MSR" selected="">N/A</option>');
    expect(html).toContain('<option value="Rockteck">Rocktec</option>');
    expect(html).toContain("<td>N/A</td>");
    expect(html).toContain("<dt>Subcontract</dt><dd>N/A</dd>");
    const rocktec=render({...payment,subcontract:"Rockteck"},false);
    expect(rocktec).toContain("<td>Rocktec</td>");
    expect(rocktec).toContain("<dt>Subcontract</dt><dd>Rocktec</dd>");
    expect(render({...payment,subcontract:null})).toContain("<dt>Subcontract</dt><dd>—</dd>");
  });
  it("displays applied filters when closed and preserves all their values and links", () => {
    const html = render({ ...payment, status: "held" }, true, 1, {
      q: "parts", site: 1, status: "held", from: "2026-12-28", to: "2026-12-30",
    });
    expect(html).toContain("Hold · Test site · 2026-12-28 to 2026-12-30 · Search: parts");
    expect(html).toContain('value="parts"');
    expect(html).toContain('value="held" selected=""');
    expect(html).toContain('value="2026-12-28"');
    expect(html).toContain('value="2026-12-30"');
    expect(html).toContain('pay-summary-card--held pay-selected');
  });

  it("shows an eye-only invoice link and three icon actions in both desktop rows and mobile cards", () => {
    const html = render(payment);
    expect(html).not.toContain("Review payment");
    expect(html).not.toContain("> Preview</a>");
    expect(html).toContain("pay-card-actions--queue");
    for (const name of ["Preview invoice", "Approve", "Hold", "Clarification"]) {
      expect(html.match(new RegExp(`aria-label="${name}"`, "g"))).toHaveLength(2);
    }
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(6);
    expect(html.match(/<dialog\b/g)).toHaveLength(2);
    expect(html).toContain('href="/payments/invoice/1"');
    expect(html).toContain('href="/payments/test-payment-01"');
  });

  it("uses serial numbers across pages and hides payment code, date and creator only in the queue", () => {
    const html = render(payment, true, 2);
    expect(html).toContain("<th>S.No.</th>");
    expect(html).toContain('class="pay-queue-number">21</strong>');
    expect(html).toContain('aria-label="Payment number 21">21.</span>');
    expect(html).not.toContain("Payment / Date");
    expect(html).not.toContain("PAY-TEST-PAY");
    expect(html).not.toContain("2026-12-29");
    expect(html).not.toContain("Test creator");
    expect(html).toContain('title="Payment details" href="/payments/test-payment-01"');
    expect(html).toContain("Sample supplier");
  });

  it("does not expose director actions to non-eligible records", () => {
    const html = render({ ...payment, canDecide: false });
    expect(html).not.toContain("Director actions");
    expect(html).not.toContain("aria-haspopup");
    expect(html).toContain('href="/payments/test-payment-01"');
  });

  it("preserves history details, correction links and export instead of direct decisions", () => {
    const html = render({ ...payment, status: "clarification", canEdit: true, canDecide: false, directorRemarks: "Correct the bill" }, false);
    expect(html).toContain("Respond");
    expect(html).toContain("Details");
    expect(html).toContain("Download Excel");
    expect(html).not.toContain("Director actions");
    expect(html).toContain("Correct the bill");
    expect(html).toContain("Payment / Date");
    expect(html).toContain("2026-12-29");
    expect(html).toContain("Test creator");
  });

  it("offers to change an approval only to those who may, and says when there is no invoice", () => {
    const approved = { ...payment, status: "approved", canDecide: false, invoice: null } as const;
    expect(render({ ...approved, canReopen: true }, false)).toContain('href="/payments/test-payment-01#change"');
    const html = render(approved, false);
    expect(html).not.toContain("Change approval");
    expect(html).toContain("No invoice");
  });
});
