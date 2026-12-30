import { describe, expect, it } from "vitest";
import { tableGroups } from "./table-groups";
import type { TableRow } from "./data-table";

describe("table groups", () => {
  const row = (id: string, siteId?: string, site?: string): TableRow => ({
    id, cells: [id], ...(siteId && site ? { group: { id: siteId, label: site } } : {}),
  });

  it("preserves normal table order and handles empty results", () => {
    expect(tableGroups([])).toEqual([]);
    expect(tableGroups([row("2"), row("1")]).map((g) => g.rows.map((r) => r.id))).toEqual([["2", "1"]]);
  });
  it("groups by site id, sorts site names and preserves the existing sort within a site", () => {
    const groups = tableGroups([row("3", "2", "Site B"), row("2", "1", "Site A"), row("1", "2", "Site B"), row("4", "3", "Site A"), row("5", "none", "No site")]);
    expect(groups.map((g) => [g.id, g.rows.map((r) => r.id)])).toEqual([["none", ["5"]], ["1", ["2"]], ["3", ["4"]], ["2", ["3", "1"]]]);
  });
});
