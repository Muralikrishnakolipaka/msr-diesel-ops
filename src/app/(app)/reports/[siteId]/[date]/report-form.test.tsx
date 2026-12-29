import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ReportView } from "@/features/operations/application/reports";
import { ReportForm } from "./report-form";

vi.mock("../../actions", () => ({ requestChange: vi.fn(), saveReport: vi.fn() }));
vi.mock("./place", () => ({ currentPlace: vi.fn() }));

const vehicle: ReportView["lines"][number] = {
  id: 1, assetId: null, custom: {}, vehicleTypeId: 1, purpose: null, registration: "TEST-1",
  vehicle: "Test vehicle", litres: 15, startMeter: 10, closeMeter: 12, run: null, worked: 2, typed: false,
  meterUnit: "hours", holes: null, holeDepthFt: null, trips: 2, tonnage: 3,
  breakdown: false, remarks: "", shift: "day", vehicleCategory: "hire",
};
const report: ReportView = {
  id: 1, version: 2, status: "draft",
  received: 20, pricePerLitre: null, used: 15, adjustment: 0, opening: 50, closing: 55,
  openingTyped: null, usedTyped: null, balanceTyped: null,
  tripsDay: null, tripsNight: null, tonnageDay: null, tonnageNight: null,
  remarks: "", custom: {}, submittedBy: null, verifiedBy: null, place: null, adjustments: [], lines: [vehicle],
};
const render = (lines: ReportView["lines"]) => renderToStaticMarkup(
  <ReportForm siteId={1} date="2026-01-01" report={{ ...report, lines }} opening={50} asksOpening={false}
    lastClose={{}} vehicleTypes={[{ id: 1, label: "Test vehicle", active: true }]} canSubmit asRequest={false}
    machines={[]} customFields={[]} />,
);

describe("vehicle entry form", () => {
  it("renders a required vehicle selector and category, with no purpose control", () => {
    const html = render([vehicle]);
    expect(html).toContain('aria-label="Vehicle" required=""');
    expect(html).toContain("Select vehicle");
    expect(html).not.toContain("Not a machine");
    expect(html).not.toContain('aria-label="Purpose"');
    expect(html).not.toContain('placeholder="Purpose"');
    expect(html).toContain("Vehicle Category");
    expect(html).toContain('<option value="own">Own</option>');
    expect(html).toContain('<option value="hire" selected="">Hire</option>');
  });

  it("keeps every entry and action in the same responsive sheet", () => {
    const html = render([vehicle, { ...vehicle, id: 2, startMeter: null, closeMeter: null }]);
    expect(html).toContain('role="region" aria-label="Vehicle entries" tabindex="0"');
    expect(html.match(/class="vehicles__row"/g)).toHaveLength(2);
    for (const field of ["category", "hsd", "smr", "cmr", "run", "trips", "tonnage", "shift", "remarks", "actions"]) {
      expect(html.match(new RegExp(`class="vehicles__${field}"`, "g"))).toHaveLength(2);
    }
    expect(html).toContain("Hours worked");
    expect(html).toContain('class="vehicles__worked">2</span>');
    expect(html).toContain('aria-label="Remove vehicle 2"');
    expect(html).toContain("Save and submit");
  });

  it("keeps the existing legacy label without rendering an editable purpose input", () => {
    const html = render([{ ...vehicle, vehicleTypeId: null, purpose: "Welding", vehicleCategory: null, vehicle: "Welding" }]);
    expect(html).toContain("Welding (existing entry)");
    expect(html).not.toContain('placeholder="Purpose"');
    expect(html).toContain('<option value="legacy" selected="">');
  });

  it("does not guess a category for a legacy vehicle", () => {
    const html = render([{ ...vehicle, vehicleCategory: null }]);
    expect(html).toContain('<option value="" disabled="" selected="">Select</option>');
  });
});
