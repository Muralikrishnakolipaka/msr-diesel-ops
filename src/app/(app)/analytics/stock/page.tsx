import type { Metadata } from "next";
import { readable } from "@/components/charts/figure";
import Link from "next/link";
import { figure, Tile } from "@/components/app/chart-view";
import { periodStock, stockOutlook } from "@/features/analytics/application/insights";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { AnalyticsHead } from "../filter-bar";
import { filters } from "../filters";
import { refusable } from "../refusal";

export const metadata: Metadata = { title: "Stock and forecast" };

const range = (n: { litres: number; low: number; high: number } | null) => (n ? `${figure(n.litres)} L (${figure(n.low)} to ${figure(n.high)})` : "Not enough data");

export default async function Stock({ searchParams }: PageProps<"/analytics/stock">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("dashboard.view") || !scope.permissions.has("report.view")) return <h1>Not available to your role</h1>;
  const chosen = await filters(scope, await searchParams);
  const { data, problem } = await refusable(async () => ({
    outlook: await stockOutlook(db(), scope, chosen.range.siteId),
    period: await periodStock(db(), scope, chosen.range),
  }));

  return (
    <>
      <AnalyticsHead scope={scope} here="/analytics/stock" title="Stock and forecast" chosen={chosen} />
      {problem && <p role="alert">{problem}</p>}
      {data && (
        <>
          <div className="tiles">
            <Tile icon="fuel" label="Received (L)" value={data.period.now.received} before={data.period.before.received} />
            <Tile label="Used (L)" value={data.period.now.used} before={data.period.before.used} />
            <Tile label="Book to dip difference (L)" value={data.period.now.adjusted}
              note={data.period.now.adjustedShare === null ? undefined : `${data.period.now.adjustedShare}% of diesel used`} />
            <Tile label="Diesel cost (₹)" value={data.period.now.cost} before={data.period.before.cost} note="Needs a price on received diesel" />
          </div>
          {data.outlook.length === 0 && <p>No reports yet.</p>}
          {data.outlook.map((s) => (
            <section key={s.siteId} className="card outlook">
              <h2><Link href={`/ledger?site=${s.siteId}`}>{s.site}</Link></h2>
              {s.unusual && (
                <p className="flags"><Link href={`/reports/${s.siteId}/${s.unusual.date}`}>Check {readable(s.unusual.date)}</Link>: {figure(s.unusual.used)} L used, usually about {figure(s.unusual.usual)} L.</p>
              )}
              <dl>
                <div><dt>Left in tank</dt><dd>{figure(s.left)} L <span className="hint">on {readable(s.asOf)}</span></dd></div>
                <div><dt>Daily use</dt><dd>{s.dailyUse === null ? "Not enough data" : `${figure(s.dailyUse)} L`}</dd></div>
                <div><dt>Days of cover</dt><dd>{s.runOut ? s.runOut.cover : "Not enough data"}</dd></div>
                <div><dt>Runs out about</dt><dd>{s.runOut ? readable(s.runOut.date) : "Not enough data"}</dd></div>
                <div><dt>Order by</dt><dd>{s.runOut ? readable(s.runOut.orderBy) : "Not enough data"}</dd></div>
                <div><dt>Needed, next 7 days</dt><dd>{range(s.week)}</dd></div>
                <div><dt>Needed, next 30 days</dt><dd>{range(s.month)}</dd></div>
                <div><dt>Used by month end</dt><dd>{s.monthEnd === null ? "Not enough data" : `${figure(s.monthEnd)} L`}</dd></div>
              </dl>
              {s.offBy !== null && <p className="hint">Over the last 30 reported days, next-day forecasts were off by {s.offBy}%.</p>}
            </section>
          ))}
          <details className="more">
            <summary>How these are worked out</summary>
            <p>Days of cover: left in tank divided by average use over the last 14 reported days. Order by: the delivery lead time (in Settings) before it runs out. Needed: the average of the same weekday over the last 8 weeks, with a low and high of one standard deviation; needs 28 reported days. Warnings are prompts to check, not findings of fault.</p>
          </details>
        </>
      )}
    </>
  );
}
