import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DprReviewToast, newDprs, ReviewBadge, type PendingDpr } from "./dpr-review-notices";

const old: PendingDpr = { id: 1, siteId: 7, site: "Araku", date: "2026-12-29", submittedBy: "Murali", submittedAt: "2026-12-29T09:00:00.000Z" };
const next = { ...old, id: 2, date: "2026-12-30" };

describe("DPR review notices", () => {
  it("does not replay older pending reports on initial load or each poll", () => {
    expect(newDprs(null, [old])).toEqual([]);
    expect(newDprs([old], [old])).toEqual([]);
    expect(newDprs([old], [old, next])).toEqual([next]);
    expect(newDprs([old, next], [next])).toEqual([]);
  });
  it("recognizes new submissions and resubmissions even when the count stays the same", () => {
    expect(newDprs([old], [next])).toEqual([next]);
    const resubmit = { ...old, submittedAt: "2026-12-30T09:00:00.000Z" };
    expect(newDprs([old], [resubmit])).toEqual([resubmit]);
  });
  it("shows a count only for pending work and links to the exact report", () => {
    expect(renderToStaticMarkup(<ReviewBadge count={0} />)).toBe("");
    expect(renderToStaticMarkup(<ReviewBadge count={3} />)).toContain("3 pending DPRs");
    const html = renderToStaticMarkup(<DprReviewToast notices={[old, next]} dismiss={vi.fn()} />);
    for (const part of ["New DPR Submitted", "Araku", "29-12-2026", "Murali", "/reports/7/2026-12-29", "View Report", "+1 new"]) expect(html).toContain(part);
  });
});
