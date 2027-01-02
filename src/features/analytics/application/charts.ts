/** Saved charts, dashboards, and running a chart for whoever is looking at it. */
import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { listFields } from "@/features/fields/application/fields";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { listAssets } from "@/features/plant/application/assets";
import { type ChartDefinition, chartInput, chartProblem, type Point, type Row, summarise } from "../domain/chart";
import { previousRange } from "../domain/stats";
import { checkRange, issueLines, lastDays, type Range, reportDays } from "./data";

type Custom = Record<string, string>;

const customValues = (custom: Custom) =>
  Object.fromEntries(Object.entries(custom).map(([id, value]) => [`field:${id}`, Number.isNaN(Number(value)) ? null : Number(value)]));
const customKeys = (custom: Custom) => Object.fromEntries(Object.entries(custom).map(([id, value]) => [`field:${id}`, value]));

async function rowsFor(db: PrismaClient, actor: AccessScope, def: ChartDefinition, range: Range): Promise<Row[]> {
  if (def.source === "stock") {
    return (await reportDays(db, actor, range)).map((r) => ({
      date: r.date,
      keys: { site: r.site, ...customKeys(r.custom) },
      values: { received: r.received, used: r.used, adjustment: r.adjustment, left: r.closing, ...customValues(r.custom) },
    }));
  }
  if (def.source === "lines") {
    return (await issueLines(db, actor, range)).map((l) => ({
      date: l.date,
      keys: { site: l.site, type: l.crusherRole ? "Crusher group" : l.type || "Not a machine", vehicle: l.crusherRole ? l.purpose : l.registration || l.type || l.purpose, ...customKeys(l.custom) },
      values: {
        litres: l.crusherRole && l.crusherRole !== "fuel" ? null : l.litres, run: l.run, trips: l.trips, tonnage: l.tonnage, feet: l.feet,
        breakdowns: l.breakdown ? 1 : 0, rows: 1, ...customValues(l.custom),
      },
    }));
  }
  // Machines are what is in the register now, so the period does not narrow them.
  return (await listAssets(db, actor, { siteId: range.siteId })).map((a) => ({
    date: null,
    keys: { site: a.site || "No site", type: a.type, status: a.status, ...customKeys(a.custom) },
    values: { machines: 1, ...customValues(a.custom) },
  }));
}

export interface ChartResult {
  points: Point[];
  /** For a single number: the same figure for the period before. */
  before: number | null;
}

export async function runChart(db: PrismaClient, actor: AccessScope, input: z.input<typeof chartInput>, window: Partial<Range> = {}): Promise<ChartResult> {
  const def = chartInput.parse(input);
  const problem = chartProblem(def, await listFields(db));
  if (problem) throw new Refused(problem);
  const own = lastDays(def.days, window.siteId);
  const range = window.from && window.to ? { from: window.from, to: window.to, siteId: window.siteId } : own;
  checkRange(actor, range);

  const points = summarise(await rowsFor(db, actor, def, range), def);
  let before: number | null = null;
  if (def.shape === "tile" && def.source !== "assets") {
    const earlier = { ...previousRange(range.from, range.to), siteId: range.siteId };
    before = summarise(await rowsFor(db, actor, def, earlier), def)[0]?.value ?? null;
  }
  return { points, before };
}

export async function listCharts(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "chart.manage");
  const charts = await db.chart.findMany({ orderBy: { name: "asc" } });
  return charts.map((c) => ({ id: c.id, name: c.name, archived: c.archived, definition: chartInput.parse(c.definition) }));
}

const chartName = z.string().trim().min(2, "Give the chart a name.").max(80);

export async function saveChart(db: PrismaClient, actor: AccessScope, id: number | null, name: string, input: z.input<typeof chartInput>) {
  requirePermission(actor, "chart.manage");
  const definition = chartInput.parse(input);
  const problem = chartProblem(definition, await listFields(db));
  if (problem) throw new Refused(problem);
  const data = { name: chartName.parse(name), definition };
  return db.$transaction(async (tx) => {
    const old = id ? await tx.chart.findUniqueOrThrow({ where: { id } }) : null;
    const chart = id
      ? await tx.chart.update({ where: { id }, data })
      : await tx.chart.create({ data: { ...data, createdBy: actor.userName } });
    await record(tx, { actor, action: id ? "chart.changed" : "chart.added", subjectType: "chart", subjectId: String(chart.id), before: old ? { name: old.name, definition: old.definition as Prisma.InputJsonValue } : undefined, after: data });
    return chart.id;
  });
}

export async function archiveChart(db: PrismaClient, actor: AccessScope, id: number, archived: boolean) {
  requirePermission(actor, "chart.manage");
  await db.$transaction(async (tx) => {
    const { name } = await tx.chart.update({ where: { id }, data: { archived } });
    await record(tx, { actor, action: archived ? "chart.archived" : "chart.restored", subjectType: "chart", subjectId: String(id), subjectName: name });
  });
}

export const dashboardInput = z.object({
  name: z.string().trim().min(2, "Give the dashboard a name.").max(80),
  chartIds: z.array(z.number().int()).max(20, "A dashboard holds up to 20 charts."),
  roleIds: z.array(z.number().int()).max(50),
});

export async function saveDashboard(db: PrismaClient, actor: AccessScope, id: number | null, input: z.input<typeof dashboardInput>) {
  requirePermission(actor, "chart.manage");
  const { name, chartIds, roleIds } = dashboardInput.parse(input);
  await db.$transaction(async (tx) => {
    const old = id ? await tx.dashboard.findUniqueOrThrow({ where: { id }, include: { charts: { orderBy: { position: "asc" } }, roles: true } }) : null;
    const dashboard = id ? await tx.dashboard.update({ where: { id }, data: { name } }) : await tx.dashboard.create({ data: { name } });
    // Charts already there keep their places; newly ticked ones go to the end.
    const kept = (await tx.dashboardChart.findMany({ where: { dashboardId: dashboard.id }, orderBy: { position: "asc" } }))
      .map((c) => c.chartId)
      .filter((chartId) => chartIds.includes(chartId));
    const ordered = [...kept, ...chartIds.filter((chartId) => !kept.includes(chartId))];
    await tx.dashboardChart.deleteMany({ where: { dashboardId: dashboard.id } });
    await tx.dashboardRole.deleteMany({ where: { dashboardId: dashboard.id } });
    await tx.dashboardChart.createMany({ data: ordered.map((chartId, position) => ({ dashboardId: dashboard.id, chartId, position })) });
    await tx.dashboardRole.createMany({ data: roleIds.map((roleId) => ({ dashboardId: dashboard.id, roleId })) });
    await record(tx, { actor, action: "dashboard.saved", subjectType: "dashboard", subjectId: String(dashboard.id),
      before: old ? { name: old.name, chartIds: old.charts.map((c) => c.chartId), roleIds: old.roles.map((r) => r.roleId) } : undefined, after: { name, chartIds: ordered, roleIds } });
  });
}

export async function listDashboards(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "dashboard.view");
  const user = await db.user.findUnique({ where: { id: actor.userId }, select: { roleId: true } });
  const all = actor.permissions.has("chart.manage");
  const dashboards = await db.dashboard.findMany({
    where: all ? {} : { OR: [{ roles: { none: {} } }, { roles: { some: { roleId: user?.roleId ?? 0 } } }] },
    orderBy: { id: "asc" },
    include: { roles: true, charts: { orderBy: { position: "asc" }, include: { chart: true } } },
  });
  return dashboards.map((d) => ({
    id: d.id,
    name: d.name,
    roleIds: d.roles.map((r) => r.roleId),
    chartIds: d.charts.map((c) => c.chartId),
    charts: d.charts.filter((c) => !c.chart.archived).map((c) => ({ id: c.chartId, name: c.chart.name, definition: chartInput.parse(c.chart.definition) })),
  }));
}
