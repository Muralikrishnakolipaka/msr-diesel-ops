import type { Metadata } from "next";
import Link from "next/link";
import { Tile } from "@/components/app/chart-view";
import { fleet } from "@/features/analytics/application/insights";
import { today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { FilterBar } from "../filter-bar";
import { filters } from "../filters";
import { refusable } from "../refusal";

export const metadata: Metadata = { title: "Fleet and reporting" };

export default async function Fleet({ searchParams }: PageProps<"/analytics/fleet">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("dashboard.view") || !scope.permissions.has("report.view")) return <h1>Not available to your role</h1>;
  const chosen = await filters(scope, await searchParams);
  const { data, problem } = await refusable(() => fleet(db(), scope, chosen.range));

  return (
    <>
      <h1>Fleet and reporting</h1>
      <FilterBar here="/analytics/fleet" sites={chosen.sites} siteId={chosen.range.siteId} from={chosen.range.from} to={chosen.range.to} />
      {problem && <p role="alert">{problem}</p>}
      {data && (
        <>
          <div className="tiles">
            <Tile icon="alert" label="Breakdown rate (%)" value={data.breakdownRate} before={data.previousRate} />
            {data.machines && <Tile icon="paper" label="Documents expired" value={data.machines.expired} />}
            {data.machines && <Tile icon="paper" label={`Documents due in ${data.warningDays} days`} value={data.machines.due} />}
            <Tile icon="trend" label="Late entries" value={data.discipline.late.length} />
            <Tile icon="alert" label="Changes after the lock period" value={data.discipline.afterLock} />
          </div>
          {data.machines && <p><Link href="/expiry">See the documents</Link></p>}

          <h2>Not reported today</h2>
          {data.discipline.missing.length === 0 ? <p>Every site has a report.</p> : (
            <ul className="rows">{data.discipline.missing.map((s) => <li key={s.siteId}><Link href={`/reports/${s.siteId}/${today()}`}>{s.site}</Link></li>)}</ul>
          )}

          <h2>Repeat breakdowns</h2>
          {data.repeats.length === 0 ? <p>No machine broke down on 3 or more days in the last 30.</p> : (
            <ul className="rows">{data.repeats.map((v) => <li key={v.key}><span>{v.name}</span><span>{v.days} days</span></li>)}</ul>
          )}

          {data.machines && (
            <details className="panel">
              <summary><strong>Idle machines: {data.machines.idle.length}</strong><span>No diesel issued in 14 days</span></summary>
              <ul className="history">{data.machines.idle.map((m) => <li key={m.id}><Link href={`/assets/${m.id}`}>{m.name}</Link> · {m.site || "No site"}</li>)}</ul>
            </details>
          )}
          {data.discipline.late.length > 0 && (
            <details className="panel">
              <summary><strong>Late entries</strong><span>Entered more than a day after the date</span></summary>
              <ul className="history">{data.discipline.late.slice(0, 100).map((r) => <li key={`${r.siteId}/${r.date}`}><Link href={`/reports/${r.siteId}/${r.date}`}>{r.date} · {r.site}</Link></li>)}</ul>
            </details>
          )}
        </>
      )}
    </>
  );
}
