/** What a chart may ask for. A definition is checked against this list; it is never turned into SQL. */
import { z } from "zod";
import { addDays, round3, sum } from "@/features/operations/domain/report";
import type { FieldDefinition } from "@/features/fields/domain/custom";

export const SOURCES = { stock: "Diesel stock", lines: "Issues to machines", assets: "Plant and machinery" } as const;
export type Source = keyof typeof SOURCES;

export const MEASURES: Record<Source, Record<string, string>> = {
  stock: { received: "Diesel received (L)", used: "Diesel used (L)", left: "Left in tank (L)", adjustment: "Stock adjustments (L)" },
  lines: { litres: "Litres issued", run: "Hours or km run", trips: "Trips", tonnage: "Tonnage", feet: "Feet drilled", breakdowns: "Breakdowns", rows: "Entries" },
  assets: { machines: "Machines" },
};

export const GROUPS: Record<Source, Record<string, string>> = {
  stock: { none: "One total", day: "Day", week: "Week", month: "Month", site: "Site" },
  lines: { none: "One total", day: "Day", week: "Week", month: "Month", site: "Site", type: "Machine type", vehicle: "Vehicle" },
  assets: { none: "One total", site: "Site", type: "Machine type", status: "Status" },
};

export const SHAPES = { tile: "Number", line: "Line", bar: "Bars", donut: "Donut", table: "Table" } as const;
export const OPS = { sum: "Total", avg: "Average", count: "Count" } as const;
export const PERIODS = { "1": "Today", "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days", "365": "Last year" } as const;
export const TIME_GROUPS = ["day", "week", "month"];

const entityOf = { stock: "report", lines: "line", assets: "asset" } as const;

export const chartInput = z.object({
  source: z.enum(Object.keys(SOURCES) as [Source, ...Source[]]),
  op: z.enum(Object.keys(OPS) as [keyof typeof OPS, ...(keyof typeof OPS)[]]),
  /** A built-in measure, or `field:<id>` for a number custom field. */
  measure: z.string().max(20),
  /** A built-in grouping, or `field:<id>` for a choice or yes/no custom field. */
  group: z.string().max(20),
  shape: z.enum(Object.keys(SHAPES) as [keyof typeof SHAPES, ...(keyof typeof SHAPES)[]]),
  days: z.coerce.number().pipe(z.union([z.literal(1), z.literal(7), z.literal(30), z.literal(90), z.literal(365)])),
});

export type ChartDefinition = z.output<typeof chartInput>;

export const usableFields = (fields: readonly FieldDefinition[], source: Source, use: "measure" | "group") =>
  fields.filter((f) => f.entity === entityOf[source] && (use === "measure" ? f.type === "number" : f.type === "choice" || f.type === "yesno"));

/** The first thing wrong with a definition, or null. */
export function chartProblem(def: ChartDefinition, fields: readonly FieldDefinition[]): string | null {
  const custom = (value: string, use: "measure" | "group") => usableFields(fields, def.source, use).some((f) => `field:${f.id}` === value);
  if (!Object.hasOwn(MEASURES[def.source], def.measure) && !custom(def.measure, "measure")) return "Choose what to measure from this data.";
  if (!Object.hasOwn(GROUPS[def.source], def.group) && !custom(def.group, "group")) return "Choose a grouping that fits this data.";
  if (def.measure === "left" && def.op !== "sum") return "Left in tank can only be totalled.";
  if (def.shape === "tile" && def.group !== "none") return "A number shows one total: set grouping to One total.";
  if (def.shape === "line" && !TIME_GROUPS.includes(def.group)) return "A line needs a grouping by day, week or month.";
  if (def.shape === "donut" && (def.group === "none" || TIME_GROUPS.includes(def.group))) return "A donut splits a total by something other than time.";
  if (def.shape === "donut" && def.op === "avg") return "Averages do not add up to a whole; use bars.";
  return null;
}

export interface Row {
  date: string | null;
  /** Where it belongs for each non-time grouping. */
  keys: Record<string, string>;
  values: Record<string, number | null>;
}

export interface Point {
  label: string;
  value: number;
}

const bucket = (date: string, group: string) => {
  if (group === "month") return date.slice(0, 7);
  // Weeks start on Monday.
  if (group === "week") return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
  return date;
};

function measure(rows: readonly Row[], def: ChartDefinition): number | null {
  if (def.measure === "left") {
    // Stock is a level, not a flow: take each site's latest and add the sites.
    const latest = new Map<string, Row>();
    for (const row of rows) if ((latest.get(row.keys.site)?.date ?? "") <= row.date!) latest.set(row.keys.site, row);
    return rows.length ? sum([...latest.values()].map((r) => r.values.left)) : null;
  }
  const values = rows.map((r) => r.values[def.measure]).filter((v): v is number => typeof v === "number");
  if (def.op === "count") return values.length;
  if (!values.length) return null;
  return def.op === "avg" ? round3(sum(values) / values.length) : sum(values);
}

/** Groups and totals rows. Time groupings run oldest first, everything else largest first. */
export function summarise(rows: readonly Row[], def: ChartDefinition): Point[] {
  const timed = TIME_GROUPS.includes(def.group);
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    const label = def.group === "none" ? "Total" : timed ? bucket(row.date!, def.group) : row.keys[def.group] || "Not set";
    const group = groups.get(label);
    if (group) group.push(row);
    else groups.set(label, [row]);
  }
  const points = [...groups].flatMap(([label, members]) => {
    const value = measure(members, def);
    return value === null ? [] : [{ label, value }];
  });
  return points.sort(timed ? (a, b) => a.label.localeCompare(b.label) : (a, b) => b.value - a.value || a.label.localeCompare(b.label));
}

/** Keeps a chart readable: the largest, then everything else as one. */
export function topWithOther(points: readonly Point[], most: number): Point[] {
  if (points.length <= most) return [...points];
  return [...points.slice(0, most - 1), { label: "Other", value: sum(points.slice(most - 1).map((p) => p.value)) }];
}
