import { renderToStaticMarkup } from "react-dom/server";
import { describe,it,expect } from "vitest";
import { ReportDownloads } from "./report-downloads";
describe("shared download actions",()=>{
  it("keeps all selected filters in the two links",()=>{
    const html=renderToStaticMarkup(<ReportDownloads href="/payments/excel?site=2&from=2026-12-29&to=2026-12-30" />);
    expect(html).toContain('href="/payments/excel?site=2&amp;from=2026-12-29&amp;to=2026-12-30"');
    expect(html).toContain('href="/payments/excel?site=2&amp;from=2026-12-29&amp;to=2026-12-30&amp;format=pdf"');
    expect(html).toContain("Download Excel");
    expect(html).toContain("Download PDF");
  });
  it("works for date-specific DPR exports without a query",()=>{
    const html=renderToStaticMarkup(<ReportDownloads compact href="/reports/2/2026-12-30/excel"/>);
    expect(html).toContain('href="/reports/2/2026-12-30/excel?format=pdf"');
  });
});
