import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PaymentView } from "@/features/payments/application/payments";
import { PaymentList } from "./ui";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ decide: vi.fn() }));

const payment: PaymentView = {
  id: "test-payment-01", version: 2, batchId: "test-batch", date: "2026-12-29", siteId: 1,
  site: "Test site", supplier: "Sample supplier", amount: "210200.00", purpose: "Parts",
  reference: "Invoice 100", status: "pending", directorRemarks: "", creator: "Test creator",
  submittedAt: "2026-12-29T00:00:00.000Z", decidedAt: null, decidedBy: "",
  canEdit: false, canDecide: true,
  invoice: { id: 1, revision: 1, filename: "bill.pdf", contentType: "application/pdf", size: 99, sha256: "test", createdAt: "2026-12-29T00:00:00.000Z" },
};
const render = (p: PaymentView, queue = true, page = 1) => renderToStaticMarkup(
  <PaymentList list={{ rows: [p], count: page === 1 ? 1 : 21, pageSize: 20, summary: [], filters: { q: "", site: 0, status: "", from: "", to: "", page } }} sites={[{ id: 1, name: "Test site" }]} queue={queue} canExport />,
);

describe("Director approval controls", () => {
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
});
