/** The dashboards shared with this role, on Analytics and on the office's home page. */
import { ChartView } from "@/components/app/chart-view";
import { listDashboards, runChart } from "@/features/analytics/application/charts";
import type { AccessScope } from "@/features/identity/domain/access";
import { db } from "@/infrastructure/db";
import { refusable } from "./refusal";

export async function Boards({ scope, chosen }: { scope: AccessScope; chosen: { from?: string; to?: string; siteId?: number } }) {
  const dashboards = await listDashboards(db(), scope);
  const shown = await Promise.all(
    dashboards.map(async (d) => ({
      ...d,
      results: await Promise.all(d.charts.map(async (c) => ({ chart: c, ...(await refusable(() => runChart(db(), scope, c.definition, chosen))) }))),
    })),
  );

  if (shown.length === 0) return <p>No dashboard is shared with your role yet.</p>;
  return shown.map((d) => (
    <section key={d.id} className="board" aria-label={d.name}>
      <h2>{d.name}</h2>
      {/* Single numbers lead as a row of tiles; the drawn charts follow. */}
      <div className="tiles chartcard--wide">
        {d.results.map(({ chart, data }) => data && chart.definition.shape === "tile" && <ChartView key={chart.id} name={chart.name} definition={chart.definition} {...data} />)}
      </div>
      {d.results.map(({ chart, data, problem }) =>
        !data ? <p key={chart.id} className="card">{chart.name}: {problem}</p>
          : chart.definition.shape !== "tile" && <ChartView key={chart.id} name={chart.name} definition={chart.definition} {...data} />)}
    </section>
  ));
}
