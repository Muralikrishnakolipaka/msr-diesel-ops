import type { Metadata } from "next";
import Link from "next/link";
import { figure, Tile } from "@/components/app/chart-view";
import { ChartCard, RankBars } from "@/components/charts/charts";
import { DataTable } from "@/components/charts/data-table";
import { usage } from "@/features/analytics/application/insights";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { FilterBar } from "../filter-bar";
import { filters } from "../filters";
import { refusable } from "../refusal";

export const metadata: Metadata = { title: "Usage and efficiency" };

type Consumption = { label: string; litres: number; perHour: number | null; perKm: number | null; perTrip: number | null; perTonne: number | null };

const RATES = ["Litres", "L per hour", "L per km", "L per trip", "L per tonne"].map((label) => ({ label, numeric: true }));
const rates = (r: Omit<Consumption, "label">) => [r.litres, r.perHour, r.perKm, r.perTrip, r.perTonne];

function Ranking({ title, noun, rows }: { title: string; noun: string; rows: Consumption[] }) {
  return (
    <>
      <h2>{title}</h2>
      <DataTable noun={noun} sort={{ column: 1, down: true }} columns={[{ label: "Name" }, ...RATES]} rows={rows.map((r) => ({ id: r.label, cells: [r.label, ...rates(r)] }))} />
    </>
  );
}

export default async function Usage({ searchParams }: PageProps<"/analytics/usage">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("dashboard.view") || !scope.permissions.has("report.view")) return <h1>Not available to your role</h1>;
  const chosen = await filters(scope, await searchParams);
  const { data, problem } = await refusable(() => usage(db(), scope, chosen.range));

  return (
    <>
      <h1>Usage and efficiency</h1>
      <FilterBar here="/analytics/usage" sites={chosen.sites} siteId={chosen.range.siteId} from={chosen.range.from} to={chosen.range.to} />
      {problem && <p role="alert">{problem}</p>}
      {data && (
        <>
          <div className="tiles">
            <Tile icon="fuel" label="Litres issued" value={data.entries ? data.total.litres : null} before={data.previous.litres} />
            <Tile label="Litres per hour" value={data.total.perHour} before={data.previous.perHour} />
            <Tile label="Litres per km" value={data.total.perKm} before={data.previous.perKm} />
            <Tile label="Litres per tonne" value={data.total.perTonne} before={data.previous.perTonne} />
          </div>
          {data.unusual.map((u) => (
            <p key={u.key} className="flags">
              <Link href={`/reports/${u.siteId}/${u.date}`}>Check {u.name} on {u.date}</Link>: {figure(u.rate)} L per {u.unit}, usually about {figure(u.usual)}.
            </p>
          ))}
          {data.entries === 0 ? <p>No diesel was issued in these dates.</p> : (
            <>
              <div className="board">
                <ChartCard title="Litres by site"><RankBars data={data.bySite.map((r) => ({ label: r.label, value: r.litres }))} /></ChartCard>
                <ChartCard title="Litres by machine type"><RankBars data={data.byType.map((r) => ({ label: r.label, value: r.litres }))} /></ChartCard>
                <ChartCard title="Heaviest users" sub="Litres issued"><RankBars data={data.vehicles.map((v) => ({ label: v.name, value: v.litres }))} share={false} /></ChartCard>
              </div>
              <h2>Vehicles</h2>
              <DataTable
                noun="vehicle"
                sort={{ column: 1, down: true }}
                columns={[{ label: "Vehicle" }, ...RATES, { label: "Last report" }]}
                rows={data.vehicles.map((v) => ({
                  id: v.key,
                  href: v.reports[0] ? `/reports/${v.reports[0].siteId}/${v.reports[0].date}` : undefined,
                  cells: [v.name, ...rates(v), v.reports[0]?.date ?? null],
                }))}
              />
              <Ranking title="By machine type" noun="type" rows={data.byType} />
              <Ranking title="By site" noun="site" rows={data.bySite} />
            </>
          )}
        </>
      )}
    </>
  );
}
