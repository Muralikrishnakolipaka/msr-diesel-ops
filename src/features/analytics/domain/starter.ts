/** The dashboard a new installation starts with. */
import type { ChartDefinition } from "./chart";

const chart = (name: string, definition: ChartDefinition) => ({ name, definition });

export const STARTER_DASHBOARD = "Overview";
export const STARTER_CHARTS = [
  chart("Left in tank", { source: "stock", op: "sum", measure: "left", group: "none", shape: "tile", days: 365 }),
  chart("Diesel received", { source: "stock", op: "sum", measure: "received", group: "none", shape: "tile", days: 30 }),
  chart("Diesel used", { source: "stock", op: "sum", measure: "used", group: "none", shape: "tile", days: 30 }),
  chart("Diesel used by day", { source: "stock", op: "sum", measure: "used", group: "day", shape: "line", days: 30 }),
  chart("Use by machine type", { source: "lines", op: "sum", measure: "litres", group: "type", shape: "bar", days: 30 }),
  chart("Breakdowns by machine type", { source: "lines", op: "sum", measure: "breakdowns", group: "type", shape: "bar", days: 30 }),
  // The plant register, which has figures before the first daily report.
  chart("Machines in the register", { source: "assets", op: "sum", measure: "machines", group: "none", shape: "tile", days: 30 }),
  chart("Machines by site", { source: "assets", op: "sum", measure: "machines", group: "site", shape: "bar", days: 30 }),
  chart("Machines by type", { source: "assets", op: "sum", measure: "machines", group: "type", shape: "bar", days: 30 }),
];
