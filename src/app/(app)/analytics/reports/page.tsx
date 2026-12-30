import { ReportDownloads } from "@/components/app/report-downloads";
import type { Metadata } from "next";
import Link from "next/link";
import { DataTable } from "@/components/charts/data-table";
import { type DayReportKey, dayReports, isDayReport, runDayReport } from "@/features/analytics/application/day-reports";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { AnalyticsHead } from "../filter-bar";
import { filters, keep, one } from "../filters";
import { refusable } from "../refusal";
import { ReportPicker } from "./picker";

export const metadata: Metadata = { title: "Reports" };

export default async function Reports({ searchParams }: PageProps<"/analytics/reports">) {
  const { scope } = await requireUser();
  const reports = dayReports(scope);
  if (!reports.length) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const chosen = await filters(scope, query);
  const asked = one(query, "show") ?? "";
  const show: DayReportKey = isDayReport(asked) && reports.some((r) => r.key === asked) ? asked : reports[0].key;
  const report = reports.find((r) => r.key === show)!;
  const { data, problem } = await refusable(() => runDayReport(db(), scope, show, chosen.range));
  const link = (key: string) => `/analytics/reports${keep(chosen, { show: key })}`;
  const groups = [...Map.groupBy(reports, (r) => r.group)];

  return (
    <>
      <AnalyticsHead scope={scope} here="/analytics/reports" title="Reports" chosen={chosen} hidden={{ show }} />
      <div className="library">
        <nav className="card library__list" aria-label="Reports">
          {groups.map(([group, list]) => (
            <section key={group}>
              <h2>{group}</h2>
              {list.map((r) => <Link key={r.key} href={link(r.key)} aria-current={r.key === show ? "page" : undefined} scroll={false}>{r.name}</Link>)}
            </section>
          ))}
        </nav>
        <ReportPicker value={link(show)} groups={groups.map(([group, list]) => [group, list.map((r) => [link(r.key), r.name])])} />
        <section className="library__report" aria-labelledby="report-name">
          <div className="library__head">
            <div><h2 id="report-name">{report.name}</h2><p className="hint">{report.about}</p></div>
            {report.download && data && data.rows.length > 0 && <ReportDownloads href={`/analytics/reports/excel?${new URLSearchParams({ show, from: chosen.range.from, to: chosen.range.to, ...(chosen.range.siteId ? { site: String(chosen.range.siteId) } : {}) })}`} compact/>}
          </div>
          {problem && <p role="alert">{problem}</p>}
          {data && (data.rows.length === 0
            ? <p className="card hint">Nothing to report for these dates.</p>
            : <DataTable key={show} noun={report.noun} columns={data.columns} rows={data.rows} />)}
        </section>
      </div>
    </>
  );
}
