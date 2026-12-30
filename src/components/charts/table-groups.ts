import type { TableRow } from "./data-table";

/** Group already filtered/sorted rows by stable site id, preserving row order within each site. */
export function tableGroups(rows: readonly TableRow[]) {
  const groups = [...Map.groupBy(rows, (row) => row.group?.id ?? "")].map(([id, own]) => ({
    id, label: own[0].group?.label ?? "", rows: own,
  }));
  return groups.sort((a, b) => a.label.localeCompare(b.label, "en-IN", { numeric: true }) || a.id.localeCompare(b.id));
}
