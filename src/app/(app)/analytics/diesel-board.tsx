/** Diesel at a glance, laid out as Cadra's reporting overview: figures, a trend beside a dial, a ranking, then every site. */
import type { ReactNode } from "react";
import Link from "next/link";
import { AreaLine, ChartCard, Columns, Gauge, Minis, RankBars } from "@/components/charts/charts";
import { DataTable } from "@/components/charts/data-table";
import { figure } from "@/components/charts/figure";
import { KpiCard } from "@/components/charts/kpi-card";
import type { DailyOverview } from "@/features/analytics/application/overview";
import { sum } from "@/features/operations/domain/report";
import { type Chosen, keep } from "./filters";

const STATUS = { draft: "Draft", submitted: "To check", verified: "Verified" } as const;
const whole = (value: number | null) => (value === null ? "—" : Math.round(value).toLocaleString("en-IN"));

/** The first of these with anything in it; sites differ in what they write down. */
const WORK = [["tonnage", "Tonnage moved", " t"], ["trips", "Trips made", ""], ["hours", "Machine hours", " h"]] as const;

export function LivePill({ data }: { data: DailyOverview }) {
  const all = data.sites.length;
  return (
    <Link href="/analytics/reports?show=missing&period=today" className="live">
      <i className={data.reportedToday === all ? "tone-good" : "tone-bad"} aria-hidden="true" />
      <span><b>{data.reportedToday} of {all}</b> {all === 1 ? "site" : "sites"} reported today</span>
      <span className="live__meter" aria-hidden="true"><i style={{ width: `${all ? (data.reportedToday / all) * 100 : 0}%` }} /></span>
    </Link>
  );
}

export function DieselBoard({ data, chosen, children }: { data: DailyOverview; chosen: Chosen; children?: ReactNode }) {
  const { days } = data;
  const recent = days.slice(-14);
  const change = (amount: number | null) => (amount === null ? null : { amount, unit: "%", against: "on the last period" });
  const done = WORK.find(([key]) => days.some((d) => d[key] > 0));
  const amounts = done ? days.map((d) => d[done[0]]) : [];
  const worked = sum(amounts);
  const several = data.sites.length > 1;
  const ranking = several
    ? data.sites.filter((s) => (s.used ?? 0) > 0).map((s) => ({ label: s.name, value: s.used!, href: `/analytics${keep({ ...chosen, range: { ...chosen.range, siteId: s.id } })}`, note: [s.perHour !== null && `${figure(s.perHour)} L an hour`, s.cover !== null && `${s.cover} days left`].filter(Boolean).join(" · ") || undefined })).sort((a, b) => b.value - a.value)
    : data.types;
  return (
    <section className="cockpit" aria-label="Diesel">
      <div className="kpis">
        <KpiCard tone="ink" icon="fuel" label="Left in tanks" value={whole(data.left)} unit="L" href={`/analytics/stock${keep(chosen)}`}
          badge={data.lowest ? { text: `${data.lowest.cover} ${data.lowest.cover === 1 ? "day" : "days"} at ${data.lowest.site}`, tone: data.orderNow ? "bad" : "plain" } : undefined} note={data.lowest ? undefined : "Cover shows after 14 reports"} />
        <KpiCard tone="accent" icon="trend" label="Used" value={whole(data.used.value)} unit="L" spark={recent.map((d) => d.used)} change={change(data.used.change)} note={data.used.change === null ? "In these dates" : undefined} href={`/analytics/usage${keep(chosen)}`} />
        <KpiCard icon="received" label="Received" value={whole(data.received.value)} unit="L" spark={recent.map((d) => d.received)} change={change(data.received.change)} note={data.received.change === null ? "In these dates" : undefined} />
        <KpiCard icon="check" label="Missing reports" value={String(data.reporting.missing)} href={`/analytics/reports${keep(chosen, { show: "missing" })}`}
          badge={data.reporting.missing ? undefined : { text: "All in", tone: "good" }} note={`of ${data.reporting.expected} due in these dates`} />
      </div>
      {children}
      <div className="cockpit__grid">
        <ChartCard className="cockpit__two" icon="trend" title="Used and received" sub="Litres a day">
          <AreaLine label="Used" data={days.map((d) => ({ label: d.date, value: d.used }))} second={{ label: "Received", values: days.map((d) => d.received) }} />
        </ChartCard>
        <ChartCard icon="gauge" title="Reporting" sub={`${data.reporting.expected - data.reporting.missing} of ${data.reporting.expected} reports in`}>
          <Gauge percent={data.reporting.percent} label="reported" days={data.reporting.days} />
        </ChartCard>
        {done && (
          <ChartCard icon="bars" title={done[1]} sub="Last 14 days">
            <Columns data={recent.map((d) => ({ label: d.date, value: d[done[0]] }))} unit={done[2]} />
            <Minis items={[["Total", `${whole(worked)}${done[2]}`], ["Average a day", `${figure(Math.round((worked / Math.max(1, amounts.filter(Boolean).length)) * 10) / 10)}${done[2]}`], ["Breakdowns", String(sum(days.map((d) => d.breakdowns)))]]} />
          </ChartCard>
        )}
        {ranking.length > 0 && (
          <ChartCard className={done ? "cockpit__two" : "chartcard--wide"} icon={several ? "site" : "machine"} title={several ? "Diesel by site" : "Diesel by machine type"} sub="Litres in these dates"><RankBars data={ranking} open={6} /></ChartCard>
        )}
      </div>
      <h2>Sites today</h2>
      <DataTable noun="site" columns={[{ label: "Site" }, { label: "Today" }, { label: "Left (L)", numeric: true }, { label: "Days left", numeric: true }, { label: "Order by" }, { label: "Used (L)", numeric: true }, { label: "L per hour", numeric: true }, { label: "Reported %", numeric: true }]}
        rows={data.sites.map((s) => ({ id: String(s.id), href: `/reports/${s.id}/${data.today}`, cells: [s.name, s.status ? STATUS[s.status] : "Not entered", s.left, s.cover, s.orderBy, s.used, s.perHour, s.reporting] }))} />
    </section>
  );
}
