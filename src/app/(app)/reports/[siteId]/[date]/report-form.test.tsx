import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ReportView } from "@/features/operations/application/reports";
import { ReportForm, type ReportFormProps } from "./report-form";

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
const render = (lines: ReportView["lines"], machines: ReportFormProps["machines"] = []) => renderToStaticMarkup(
  <ReportForm siteId={1} date="2026-01-01" report={{ ...report, lines }} opening={50} previousPrice={null} asksOpening={false}
    lastClose={{}} vehicleTypes={[{ id: 1, label: "Test vehicle", active: true }]} canSubmit asRequest={false}
    machines={machines} customFields={[]} />,
);

describe("site price carry-forward", () => {
  const prior = { pricePerLitre: 94.5, date: "2025-12-31" };
  const renderPrice = (saved: ReportView | null, previousPrice: ReportFormProps["previousPrice"]) => renderToStaticMarkup(
    <ReportForm siteId={1} date="2026-01-01" report={saved} opening={50} previousPrice={previousPrice} asksOpening={false}
      lastClose={{}} vehicleTypes={[]} canSubmit asRequest={false} machines={[]} customFields={[]} />,
  );
  const priceInput = (html: string) => html.match(/Price per litre \(optional\)<input[^>]+>/)?.[0];
  it("prefills the same site's previous price in a new report, with its source date", () => {
    const html = renderPrice(null, prior);
    expect(priceInput(html)).toContain('value="94.5"');
    expect(html).toContain("Last saved price for this site: ₹94.5 on 2025-12-31");
    expect(priceInput(html)).not.toContain("required");
  });
  it("leaves the price empty on new sites and preserves saved prices, including blank", () => {
    expect(priceInput(renderPrice(null, null))).toContain('value=""');
    expect(priceInput(renderPrice(report, prior))).toContain('value=""');
    expect(priceInput(renderPrice({ ...report, pricePerLitre: 96.2 }, prior))).toContain('value="96.2"');
    expect(renderPrice(report, prior)).not.toContain("Last saved price for this site");
  });
});

describe("vehicle entry form", () => {
  it("prefills every assigned vehicle with required coverage and a No Work action", () => {
    const html = render([], [
      { id: 5, typeId: 1, label: "Tipper — AP01AB1234", registration: "AP01AB1234" },
      { id: 6, typeId: 1, label: "Tipper — AP02AB1234", registration: "AP02AB1234" },
    ]);
    expect(html).toContain("0 of 2 assigned vehicles accounted for");
    expect(html).toContain("Tipper — AP01AB1234");
    expect(html).toContain("Tipper — AP02AB1234");
    expect(html).toContain('aria-label="Mark vehicle 1 No Work"');
    expect(html).toContain('aria-label="Mark vehicle 2 No Work"');
    expect(html).not.toContain('aria-label="Remove vehicle 1"');
    expect(html).not.toContain('aria-label="Remove vehicle 2"');
  });

  it("excludes a vehicle already saved in another row, including matching manual registration", () => {
    const machines = [{ id: 5, typeId: 1, label: "Tipper — AP01AB1234", registration: "AP01AB1234" }];
    const other = { ...vehicle, id: 2, registration: "TEST-2" };
    const registered = render([{ ...vehicle, assetId: 5, registration: "AP01AB1234" }, other], machines);
    expect(registered.match(/value="a5"/g)).toHaveLength(1);
    const manual = render([{ ...vehicle, vehicleTypeId: null, manualVehicleName: "Tipper", registration: "ap-01-ab-1234" }, other], machines);
    expect(manual.match(/value="a5"/g)).toHaveLength(1);
    expect(render([other], machines)).toContain('value="a5"');
  });

  it("renders compact mobile summaries while retaining every saved input", () => {
    const machines = [{ id: 5, typeId: 1, label: "Tipper — AP01AB1234", registration: "AP01AB1234" }];
    const html = render([
      { ...vehicle, assetId: 5, registration: "AP01AB1234" },
      { ...vehicle, id: 2, vehicleTypeId: null, manualVehicleName: "Excavator", registration: "MAN-2", vehicleCategory: "own", litres: 25 },
    ], machines);
    expect(html).toContain("2 vehicles · 40 L HSD");
    expect(html).toContain("1. Tipper — AP01AB1234");
    expect(html).toContain("2. Excavator — MAN-2");
    expect(html).toContain("<span>Own</span><span>HSD: 25 L</span>");
    expect(html.match(/class="entry-summary" aria-expanded="false"/g)).toHaveLength(2);
    expect(html.match(/aria-label="Vehicle" required=""/g)).toHaveLength(2);
    expect(html).toContain("noValidate");
  });

  it("opens only the first incomplete saved entry", () => {
    const html = render([vehicle, { ...vehicle, id: 2, vehicleCategory: null }, { ...vehicle, id: 3, vehicleCategory: null }]);
    expect(html).toContain('data-entry-key="vehicle:1" data-collapsed="true"');
    expect(html).toContain('data-entry-key="vehicle:2" data-collapsed="false"');
    expect(html).toContain('data-entry-key="vehicle:3" data-collapsed="true"');
    expect(html.match(/class="entry-summary" aria-expanded="true"/g)).toHaveLength(1);
  });

  it("renders group HSD once and three components without registration controls", () => {
    const html = render((["fuel", "jaw", "cone", "screen"] as const).map((crusherRole, i) => ({
      ...vehicle, id: i + 10, vehicleTypeId: null, registration: "", crusherGroup: "Mobile Crusher", crusherRole,
      litres: i === 0 ? 600 : 0, startMeter: i === 0 ? null : 100, closeMeter: i === 0 ? null : 108,
    })));
    expect(html).toContain("Shared HSD (L)");
    expect(html).toContain("Shared HSD: 600 L");
    expect(html).toContain("0 vehicles · 1 crusher group · 600 L HSD");
    expect(html.match(/class="entry-summary"/g)).toHaveLength(1);
    expect(html).toContain("Jaw Crusher");
    expect(html).toContain("Cone Crusher");
    expect(html).toContain("Screen");
    expect(html).not.toContain('aria-label="Registration"');
    expect(html.match(/class="crusher-group__component"/g)).toHaveLength(3);
  });

  it("renders a required vehicle selector and category, with no purpose control", () => {
    const html = render([vehicle]);
    expect(html).toContain('aria-label="Vehicle" required=""');
    expect(html).toContain("Select vehicle");
    expect(html).toContain("+ Add Manually");
    expect(html).not.toContain("Search name / Reg. no");
    expect(html).not.toContain('type="search"');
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
