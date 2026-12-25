import type { Metadata } from "next";
import Link from "next/link";
import { figure, Tile } from "@/components/app/chart-view";
import { usage } from "@/features/analytics/application/insights";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { FilterBar } from "../filter-bar";
import { filters } from "../filters";
import { refusable } from "../refusal";

export const metadata: Metadata = { title: "Usage and efficiency" };

const cell = (value: number | null) => (value === null ? "—" : figure(value));
type Consumption = { label: string; litres: number; perHour: number | null; perKm: number | null; perTrip: number | null; perTonne: number | null };

function Ranking({ title, rows }: { title: string; rows: Consumption[] }) {
  return (
    <>
      <h2>{title}</h2>
      <div className="scroll card">
        <table className="table">
          <thead><tr><th>Name</th><th>Litres</th><th>L per hour</th><th>L per km</th><th>L per trip</th><th>L per tonne</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}><th scope="row">{r.label}</th><td>{figure(r.litres)}</td><td>{cell(r.perHour)}</td><td>{cell(r.perKm)}</td><td>{cell(r.perTrip)}</td><td>{cell(r.perTonne)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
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
            <Tile label="Litres issued" value={data.entries ? data.total.litres : null} before={data.previous.litres} />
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
              <h2>Vehicles</h2>
              {data.vehicles.slice(0, 50).map((v) => (
                <details key={v.key} className="panel">
                  <summary>
                    <strong>{v.name}: {figure(v.litres)} L</strong>
                    <span>{[v.perHour !== null && `${figure(v.perHour)} L per hour`, v.perKm !== null && `${figure(v.perKm)} L per km`, v.perTrip !== null && `${figure(v.perTrip)} L per trip`, v.perTonne !== null && `${figure(v.perTonne)} L per tonne`].filter(Boolean).join(" · ") || "No meter readings or trips"}</span>
                  </summary>
                  <ul className="history">{v.reports.map((r) => <li key={`${r.siteId}/${r.date}`}><Link href={`/reports/${r.siteId}/${r.date}`}>{r.date} · {r.site}</Link></li>)}</ul>
                </details>
              ))}
              <Ranking title="By machine type" rows={data.byType} />
              <Ranking title="By site" rows={data.bySite} />
            </>
          )}
        </>
      )}
    </>
  );
}
