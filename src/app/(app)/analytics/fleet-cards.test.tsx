import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FleetRow } from "@/features/plant/domain/fleet-summary";
import { FleetCards, fleetHref } from "./fleet-cards";
import { ActionCentre, type ActionItem } from "./action-centre";

const row = (category: string, states: FleetRow["states"]): FleetRow => ({
  category, states, total: Object.values(states).reduce((a, b) => a + b, 0), papers: {} as FleetRow["papers"],
});
const all = row("All machines", { working: 8, breakdown: 1, idle: 2, unset: 1 });
const tipper = row("Tipper", { working: 3, breakdown: 1, idle: 1, unset: 1 });

describe("Fleet V2 presentation", () => {
  it("links five fleet KPIs and every category metric to the existing authorised drill-down", () => {
    const html = renderToStaticMarkup(<FleetCards all={all} rows={[tipper]} siteId={7} download />);
    for (const state of ["working", "breakdown", "idle", "unset"]) {
      expect(html).toContain('href="/analytics/vehicles?state=' + state + '&amp;site=7"');
      expect(html).toContain('href="/analytics/vehicles?type=Tipper&amp;state=' + state + '&amp;site=7"');
    }
    expect(html).toContain('href="/analytics/vehicles?site=7"');
    expect(html).toContain('href="/analytics/vehicles?type=Tipper&amp;site=7"');
    expect(html).toContain('66.7%');
    expect(html).toContain('50.0% working');
    expect(html).toContain('1 status not set');
    expect(html).toContain('href="/analytics/reports/excel?show=fleet&amp;site=7"');
    expect(html).toContain('href="/analytics/reports/excel?show=fleet&amp;site=7&amp;format=pdf"');
    expect(html).toContain('data-machine="tipper"');
  });

  it("keeps zero states available and does not expose exports when export permission is absent", () => {
    const single = row("Excavator", { working: 1, breakdown: 0, idle: 0, unset: 0 });
    const html = renderToStaticMarkup(<FleetCards all={single} rows={[single]} download={false} />);
    expect(html).toContain('aria-label="0 breakdown vehicles in Excavator"');
    expect(html).toContain('aria-label="0 not set vehicles"');
    expect(html).not.toContain('Download Excel');
    expect(html).not.toContain('Download PDF');
    expect(html).not.toContain('site=');
  });

  it("renders nothing for an empty authorised fleet, avoiding undefined ratios", () => {
    expect(renderToStaticMarkup(<FleetCards all={row("All machines", { working: 0, breakdown: 0, idle: 0, unset: 0 })} rows={[]} download />)).toBe("");
  });

  it("encodes category names and omits empty filters", () => {
    expect(fleetHref(undefined)).toBe("/analytics/vehicles");
    expect(fleetHref(5, { type: "Rock Breaker", state: "idle" })).toBe("/analytics/vehicles?type=Rock+Breaker&state=idle&site=5");
  });
});

describe("Action centre", () => {
  it("keeps the supplied action destinations, count and singular/plural labels", () => {
    const items: ActionItem[] = [
      { count: 1, one: "report to check", many: "reports to check", href: "/check", icon: "check", tone: "warning" },
      { count: 2, one: "payment waiting", many: "payments waiting", href: "/payments?tab=director", icon: "rupee", tone: "payment" },
    ];
    const html = renderToStaticMarkup(<ActionCentre items={items} />);
    expect(html).toContain('href="/check"');
    expect(html).toContain('href="/payments?tab=director"');
    expect(html).toContain('report to check');
    expect(html).toContain('payments waiting');
  });
  it("renders the existing empty message", () => {
    expect(renderToStaticMarkup(<ActionCentre items={[]} />)).toContain("Nothing is waiting for you.");
  });
});
