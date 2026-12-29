import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { today, addDays } from "@/features/operations/domain/report";
import { SITE_MANAGER } from "@/features/identity/domain/permissions";
import type { AccessScope } from "@/features/identity/domain/access";
import type { ReportView } from "@/features/operations/application/reports";
import { load } from "./load";
import { isSupervisor, mayChange } from "@/features/operations/application/reports";
import { requestsFor } from "@/features/operations/application/requests";
import ReportPage from "./page";

vi.mock("next/link", () => ({ default: ({ children }: { children: ReactNode }) => <a>{children}</a> }));
vi.mock("./load", () => ({ load: vi.fn() }));
vi.mock("@/infrastructure/db", () => ({ db: () => ({}) }));
vi.mock("@/features/settings/application/settings", () => ({ getSettings: async () => ({ entryFrom: "00:00", entryTo: "23:59" }) }));
vi.mock("@/features/operations/application/lists", () => ({ listItems: async () => [] }));
vi.mock("@/features/operations/application/requests", () => ({ requestsFor: vi.fn(async () => []) }));
vi.mock("@/features/operations/application/reports", () => ({
  isSupervisor: vi.fn(() => false),
  mayChange: vi.fn(() => true),
  reportHistory: async () => [],
}));
vi.mock("../../actions", () => ({ adjustStock: vi.fn(), removeReport: vi.fn(), verifyReport: vi.fn() }));
vi.mock("@/components/app/action-form", () => ({ ActionForm: () => null }));
vi.mock("./report-form", () => ({ ReportForm: () => <form>Vehicle entry editor</form> }));
vi.mock("./requests", () => ({ Requests: () => null }));
vi.mock("./submit-button", () => ({ SubmitButton: () => null }));
vi.mock("./where", () => ({ Where: () => null }));

const scope: AccessScope = {
  userId: "test", userName: "Test", permissions: new Set(["report.view", "report.create", "report.edit", "report.verify"]), sites: [1],
};

const report: ReportView = {
  id: 1, version: 2, status: "submitted",
  received: 20, pricePerLitre: null, used: 15, adjustment: 0, opening: 50, closing: 55,
  openingTyped: null, usedTyped: null, balanceTyped: null,
  tripsDay: null, tripsNight: null, tonnageDay: null, tonnageNight: null,
  remarks: "", custom: {}, submittedBy: "Test", verifiedBy: null, place: null, adjustments: [],
  lines: [{
    id: 1, assetId: null, custom: {}, vehicleTypeId: 1, purpose: null, registration: "TEST-1",
    vehicle: "Test vehicle", litres: 15, startMeter: 10, closeMeter: 12, run: null, worked: 2, typed: false,
    meterUnit: "hours", holes: null, holeDepthFt: null, trips: 2, tonnage: 3,
    breakdown: false, remarks: "Test remark", shift: "day", ownershipType: "hire",
  }],
};

async function render(saved: ReportView | null, actor = scope, date = "2026-01-01") {
  vi.mocked(load).mockResolvedValue({
    scope: actor, refused: null,
    view: {
      site: { id: 1, name: "Test site", code: "TEST", active: true }, date, report: saved,
      openingDate: null, opening: 50, lastClose: {}, machines: [], fields: [], flags: [], locked: false,
    },
  });
  return renderToStaticMarkup(await ReportPage({ params: Promise.resolve({ siteId: "1", date }), searchParams: Promise.resolve({}) }));
}

describe("daily report saved entries", () => {
  beforeEach(() => {
    vi.mocked(isSupervisor).mockReturnValue(false);
    vi.mocked(mayChange).mockReturnValue(true);
    vi.mocked(requestsFor).mockResolvedValue([]);
  });

  it("shows submitted rows below the collapsed change form, exactly once", async () => {
    const html = await render(report);
    expect(html).toContain("Submitted vehicle entries");
    expect(html.indexOf("Change this report")).toBeLessThan(html.indexOf("Submitted vehicle entries"));
    expect(html.indexOf("</details>")).toBeLessThan(html.indexOf("TEST-1"));
    expect(html.match(/TEST-1/g)).toHaveLength(1);
    expect(html).toContain("Test remark");
    expect(html).toContain("Vehicle Category");
    expect(html).toContain("Hire");
  });

  it("shows saved draft rows below the editable form", async () => {
    const html = await render({ ...report, status: "draft" });
    expect(html).toContain("Saved vehicle entries");
    expect(html.indexOf("</form>")).toBeLessThan(html.indexOf("Saved vehicle entries"));
    expect(html.match(/TEST-1/g)).toHaveLength(1);
  });

  it("shows a submitted report to a read-only viewer", async () => {
    vi.mocked(mayChange).mockReturnValue(false);
    const html = await render(report);
    expect(html).not.toContain("Vehicle entry editor");
    expect(html.match(/TEST-1/g)).toHaveLength(1);
  });

  it("keeps verified entries visible once", async () => {
    const html = await render({ ...report, status: "verified", verifiedBy: "Test" });
    expect(html).toContain("Submitted vehicle entries");
    expect(html.match(/TEST-1/g)).toHaveLength(1);
  });

  it("keeps submitted rows visible during a pending change request", async () => {
    vi.mocked(isSupervisor).mockReturnValue(true);
    vi.mocked(requestsFor).mockResolvedValue([{
      id: 1, status: "pending", reason: "Test correction", by: "Test", at: new Date("2026-01-01"),
      note: null, decidedBy: null, place: null, changes: [],
    }]);
    const html = await render(report);
    expect(html).toContain("Your change is waiting for the office.");
    expect(html).not.toContain("Vehicle entry editor");
    expect(html.match(/TEST-1/g)).toHaveLength(1);
  });

  it("shows a Site manager older drafts and today's submitted report in read-only mode", async () => {
    const manager: AccessScope = { ...scope, roleName: SITE_MANAGER, permissions: new Set(["report.view", "report.create", "report.edit"]) };
    vi.mocked(isSupervisor).mockReturnValue(true);
    for (const [saved, date] of [[{ ...report, status: "draft" as const }, addDays(today(), -1)], [report, today()]] as const) {
      const html = await render(saved, manager, date);
      expect(html).toContain("read-only");
      expect(html).toContain("TEST-1");
      expect(html).not.toContain("Vehicle entry editor");
      expect(html).not.toContain("Request a change");
      expect(html).not.toContain("Remove this report");
    }
    expect(await render({ ...report, status: "draft" }, manager, today())).toContain("Vehicle entry editor");
  });

  it("does not present an unsaved form as saved records", async () => {
    const html = await render(null);
    expect(html).toContain("Vehicle entry editor");
    expect(html).not.toContain("Saved vehicle entries");
    expect(html).not.toContain("Submitted vehicle entries");
  });
});
