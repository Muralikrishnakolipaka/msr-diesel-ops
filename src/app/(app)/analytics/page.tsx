import type { Metadata } from "next";
import Link from "next/link";
import { ChartView } from "@/components/app/chart-view";
import { listDashboards, runChart } from "@/features/analytics/application/charts";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { FilterBar } from "./filter-bar";
import { filters } from "./filters";
import { refusable } from "./refusal";

export const metadata: Metadata = { title: "Analytics" };

export default async function Overview({ searchParams }: PageProps<"/analytics">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("dashboard.view")) return <h1>Not available to your role</h1>;
  const { sites, range, chosen } = await filters(scope, await searchParams);
  const dashboards = await listDashboards(db(), scope);
  const shown = await Promise.all(
    dashboards.map(async (d) => ({
      ...d,
      results: await Promise.all(d.charts.map(async (c) => ({ chart: c, ...(await refusable(() => runChart(db(), scope, c.definition, { ...chosen, siteId: range.siteId }))) }))),
    })),
  );

  return (
    <>
      <h1>Analytics</h1>
      <FilterBar here="/analytics" sites={sites} siteId={range.siteId} from={chosen.from} to={chosen.to} />
      <p className="hint">Without dates, each chart covers its own period. <Link href="/ledger">Open the ledger</Link> for the reports behind the stock figures.</p>
      {shown.length === 0 && <p>No dashboard is shared with your role yet.</p>}
      {shown.map((d) => (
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
      ))}
    </>
  );
}
