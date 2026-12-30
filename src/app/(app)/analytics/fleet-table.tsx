import { ReportDownloads } from "@/components/app/report-downloads";
/** Fleet category cards and register insights use the same authorised fleet. */
import Link from "next/link";
import { ChartCard, Donut, Stacks } from "@/components/charts/charts";
import { registerStats } from "@/features/plant/domain/register-stats";
import { addDays, today } from "@/features/operations/domain/report";
import { getSettings } from "@/features/settings/application/settings";
import { ChartIcon } from "@/components/charts/icons";
import { MachineIcon } from "@/components/charts/machine-icon";
import { fleetRegister, RECENT_DAYS } from "@/features/analytics/application/fleet-register";
import type { AccessScope } from "@/features/identity/domain/access";
import { DOCUMENT_KEYS } from "@/features/plant/domain/expiry";
import { type FleetFilter, type FleetRow, fleetSummary, STATES, type MachineState } from "@/features/plant/domain/fleet-summary";
import { db } from "@/infrastructure/db";

const CARD_STATES = ["working", "breakdown", "idle"] as const;

export async function FleetTable({ scope, siteId, download }: { scope: AccessScope; siteId?: number; download: boolean }) {
  const now = today();
  const [machines, settings] = await Promise.all([fleetRegister(db(), scope, siteId, now), getSettings(db())]);
  const summary = fleetSummary(machines);
  const stats = registerStats(machines, now, addDays(now, settings.warningDays));
  const registerLink = (key: string, value: string) => `/analytics/register?${new URLSearchParams({ [key]: value, ...(siteId && machines[0]?.site ? { site: machines[0].site } : {}) })}`;
  const fleetLink = (filter: Record<string, string>) => `/analytics/vehicles?${new URLSearchParams({ ...filter, ...(siteId ? { site: String(siteId) } : {}) })}`;
  return <>
    <FleetCards {...summary} siteId={siteId} download={download} />
    {machines.length > 0 && <section className="fleet-insights" aria-label="Fleet insights">
      <h2>Fleet insights</h2>
      <div className="fleet-insights__grid">
        <ChartCard title="Ownership"><Donut data={stats.byOwner.map(d => ({ ...d, href: registerLink("owner", d.label) }))} unit="machines" /></ChartCard>
        <ChartCard title="Age of the fleet"><Donut data={stats.byAge.map(d => ({ ...d, href: d.value ? registerLink("age", d.label) : undefined }))} unit="machines" /></ChartCard>
        <ChartCard title="Status"><Donut colors={{ Working: "var(--good)", Breakdown: "var(--bad)", Idle: "var(--warn)", "Not set": "var(--muted)" }} data={(Object.keys(STATES) as MachineState[]).map(state => ({ label: STATES[state], value: summary.all.states[state], href: summary.all.states[state] ? fleetLink({ state }) : undefined }))} unit="machines" /></ChartCard>
        <ChartCard title="Documents" sub="Each paper across the machines shown" className="fleet-insights__documents">
          <Stacks data={stats.documents.map((d, i) => ({
            label: d.label, parts: [
              { label: "In order", value: d.ok, tone: "good", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "ok" }) },
              { label: "Due soon", value: d.due, tone: "warn", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "due" }) },
              { label: "Expired", value: d.expired, tone: "bad", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "expired" }) },
              { label: "Not recorded", value: d.missing, tone: "none", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "missing" }) },
            ],
          }))} />
        </ChartCard>
      </div>
    </section>}
  </>;
}

/** Uses the same authorised fleet summary for every number and drill-down. */
export function FleetCards({ rows, all, siteId, download }: { rows: FleetRow[]; all: FleetRow; siteId?: number; download: boolean }) {
  if (!all.total) return null;
  const link = (filter: FleetFilter) => `/analytics/vehicles?${new URLSearchParams(Object.entries({ ...filter, site: siteId ? String(siteId) : "" }).filter(([, v]) => v))}`;
  const card = (r: FleetRow, type?: string) => (
    <article key={r.category} className={`fleet__card${type === undefined ? " fleet__card--all" : ""}`}>
      <div className="fleet__card-head">
        <h3>{type===undefined?<ChartIcon name="machine"/>:<MachineIcon category={r.category}/>}{r.category}</h3>
        <Link prefetch={false} className="fleet__total" href={link({ type })} aria-label={`${r.total} total vehicles in ${r.category}`}>
          <strong>{r.total.toLocaleString("en-IN")}</strong><span>Total vehicles</span>
        </Link>
      </div>
      <div className="fleet__metrics">
        {CARD_STATES.map((s) => (
          <Link key={s} prefetch={false} className={`fleet__metric fleet__metric--${s}`} href={link({ type, state: s })} aria-label={`${r.states[s]} ${STATES[s].toLowerCase()} vehicles in ${r.category}`}>
            <strong>{r.states[s].toLocaleString("en-IN")}</strong><span>{STATES[s]}</span>
          </Link>
        ))}
      </div>
      {r.states.unset > 0 && <Link prefetch={false} className="fleet__unset" href={link({ type, state: "unset" })}>{r.states.unset.toLocaleString("en-IN")} status not set</Link>}
    </article>
  );
  return (
    <section className="fleet" aria-labelledby="fleet-title">
      <div className="fleet__head">
        <h2 id="fleet-title">Vehicles and machinery</h2>
        {download && <ReportDownloads href={`/analytics/reports/excel?show=fleet${siteId ? `&site=${siteId}` : ""}`} compact/>}
      </div>
      <div className="fleet__cards">{card(all)}{rows.map((r) => card(r, r.category))}</div>
      <p className="hint">Select a count to see its vehicles. Working, breakdown and idle use the latest submitted or verified daily entry in the last {RECENT_DAYS} days, otherwise the status in Machines.</p>
    </section>
  );
}
