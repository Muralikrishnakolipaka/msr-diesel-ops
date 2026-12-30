import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PaymentEntry } from "./entry";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("./actions", () => ({ discard: vi.fn(), savePaymentDrafts: vi.fn(), submitPaymentRows: vi.fn() }));

describe("payment entry", () => {
  it("renders the approved field order, mobile upload controls and submission actions", () => {
    const html = renderToStaticMarkup(<PaymentEntry sites={[{ id: 1, name: "Test site" }]} initialDate="2026-12-29" batchId="batch" firstId="first" editing={null} />);
    const fields = ["Supplier", "Amount", "Site", "Subcontract", "Purpose", "Reference", "Upload invoice"].map(name => html.indexOf(`aria-label="${name}, payment 1"`));
    expect(fields.every((index, i) => index >= 0 && (i === 0 || index > fields[i - 1]))).toBe(true);
    expect(html).toContain('capture="environment"');
    expect(html).toContain("application/pdf");
    expect(html).toContain("Add Payment");
    expect(html).toContain("Grand total");
    expect(html).toContain("Save Draft");
    expect(html).toContain("Submit for Approval");
  });
});
