/** Draws a saved chart's points with the shared chart components. */
import { AreaLine, ChartCard, Columns, Donut, RankBars } from "@/components/charts/charts";
import { DataTable } from "@/components/charts/data-table";
import { figure } from "@/components/charts/figure";
import { Tile } from "@/components/charts/tile";
import { type ChartDefinition, type Point, SOURCES, TIME_GROUPS, topWithOther } from "@/features/analytics/domain/chart";

export { figure, Tile };

const ICON = { stock: "fuel", lines: "trend", assets: "machine" } as const;

export function ChartView({ name, definition, points, before }: { name: string; definition: ChartDefinition; points: Point[]; before: number | null }) {
  if (definition.shape === "tile") return <Tile label={name} value={points[0]?.value ?? null} before={before} icon={ICON[definition.source]} />;
  const timed = TIME_GROUPS.includes(definition.group);
  return (
    <ChartCard title={name} sub={SOURCES[definition.source]} wide={definition.shape === "line"}>
      {points.length === 0 ? <p className="hint">Not enough data</p>
        : definition.shape === "line" ? <AreaLine data={points} label={name} />
        : definition.shape === "donut" ? <Donut data={points} />
        : definition.shape === "bar" ? (timed ? <Columns data={points.slice(-31)} /> : <RankBars data={points.slice(0, 50)} share={definition.op !== "avg"} />)
        : <DataTable bare noun="row" columns={[{ label: "Name", plain: true }, { label: "Value", numeric: true }]} rows={(timed ? points : topWithOther(points, 50)).map((p) => ({ id: p.label, cells: [p.label, p.value] }))} />}
    </ChartCard>
  );
}
