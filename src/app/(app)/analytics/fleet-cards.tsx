import Link from "next/link";
import { ArrowUpRight, CircleCheck, CircleHelp, PauseCircle, Truck, Wrench } from "lucide-react";
import { MachineIcon } from "@/components/charts/machine-icon";
import { ReportDownloads } from "@/components/app/report-downloads";
import { type FleetFilter, type FleetRow, STATES, type MachineState } from "@/features/plant/domain/fleet-summary";
import { RECENT_DAYS } from "@/features/analytics/application/fleet-register";

const CARD_STATES = ["working", "breakdown", "idle"] as const;
const ALL_STATES = [...CARD_STATES, "unset"] as const;
const stateIcons = { working: CircleCheck, breakdown: Wrench, idle: PauseCircle, unset: CircleHelp };
const number = (value: number) => value.toLocaleString("en-IN");
const share = (count: number, total: number) => total ? count / total * 100 : 0;
const percent = (count: number, total: number) => share(count, total).toFixed(1) + "%";

export function fleetHref(siteId: number | undefined, filter: FleetFilter = {}) {
  const query = new URLSearchParams(Object.entries(filter).filter((entry): entry is [string, string] => Boolean(entry[1])));
  if (siteId) query.set("site", String(siteId));
  return "/analytics/vehicles" + (query.size ? "?" + query : "");
}

function StatusBar({ row }: { row: FleetRow }) {
  return (
    <div className="fleet-status-bar" aria-hidden="true">
      {ALL_STATES.map(state => <span key={state} data-state={state} style={{ flexBasis: share(row.states[state], row.total) + "%" }} />)}
    </div>
  );
}

function FleetSummary({ all, siteId }: { all: FleetRow; siteId?: number }) {
  return (
    <>
      <div className="fleet-summary" aria-label="Fleet summary">
        <Link className="fleet-summary__card" data-state="total" prefetch={false} href={fleetHref(siteId)} aria-label={number(all.total) + " total vehicles"}>
          <span className="fleet-summary__label"><span className="fleet-summary__icon"><Truck size={18} aria-hidden="true" /></span>Total machinery<ArrowUpRight className="fleet-summary__arrow" size={15} aria-hidden="true" /></span>
          <strong>{number(all.total)}</strong>
        </Link>
        {ALL_STATES.map(state => {
          const Icon = stateIcons[state];
          return <Link key={state} className="fleet-summary__card" data-state={state} prefetch={false} href={fleetHref(siteId, { state })} aria-label={number(all.states[state]) + " " + STATES[state].toLowerCase() + " vehicles"}>
            <span className="fleet-summary__label"><span className="fleet-summary__icon"><Icon size={18} aria-hidden="true" /></span>{state === "unset" ? "Status not set" : STATES[state]}<ArrowUpRight className="fleet-summary__arrow" size={15} aria-hidden="true" /></span>
            <strong>{number(all.states[state])}</strong>
          </Link>;
        })}
      </div>
      <div className="fleet-distribution">
        <div className="fleet-distribution__figure"><strong>{percent(all.states.working, all.total)}</strong><span>of fleet working</span></div>
        <div className="fleet-distribution__chart">
          <StatusBar row={all} />
          <div className="fleet-distribution__legend">
            {ALL_STATES.map(state => <span key={state} data-state={state}><i aria-hidden="true" />{STATES[state]} {percent(all.states[state], all.total)}</span>)}
          </div>
        </div>
      </div>
    </>
  );
}

function CategoryCard({ row, siteId }: { row: FleetRow; siteId?: number }) {
  const link = (state?: MachineState) => fleetHref(siteId, { type: row.category, state });
  return (
    <article className="fleet__card">
      <div className="fleet__card-head">
        <h3><MachineIcon category={row.category} /><Link prefetch={false} href={link()}>{row.category}</Link></h3>
        <Link prefetch={false} className="fleet__total" href={link()} aria-label={number(row.total) + " total vehicles in " + row.category}>
          <strong>{number(row.total)}</strong><span>Total vehicles</span>
        </Link>
      </div>
      <div className="fleet__metrics">
        {CARD_STATES.map(state => (
          <Link key={state} prefetch={false} className={"fleet__metric fleet__metric--" + state} data-state={state} href={link(state)} aria-label={number(row.states[state]) + " " + STATES[state].toLowerCase() + " vehicles in " + row.category}>
            <strong>{number(row.states[state])}</strong><span>{STATES[state]}</span>
          </Link>
        ))}
      </div>
      <StatusBar row={row} />
      <div className="fleet-card__footer">
        {row.states.unset > 0 ? <Link prefetch={false} className="fleet__unset" href={link("unset")}>{number(row.states.unset)} status not set</Link> : <span />}
        <span className="fleet-card__share">{percent(row.states.working, row.total)} working</span>
      </div>
    </article>
  );
}

/** Every number and link is presented from the same site's authorised summary. */
export function FleetCards({ rows, all, siteId, download }: { rows: FleetRow[]; all: FleetRow; siteId?: number; download: boolean }) {
  if (!all.total) return null;
  return (
    <section className="fleet fleet-v2" aria-labelledby="fleet-title">
      <div className="fleet__head">
        <h2 id="fleet-title">Vehicles and machinery</h2>
        {download && <ReportDownloads href={"/analytics/reports/excel?show=fleet" + (siteId ? "&site=" + siteId : "")} compact />}
      </div>
      <FleetSummary all={all} siteId={siteId} />
      <h3 className="fleet-categories__title">Machinery by category</h3>
      <div className="fleet__cards">{rows.map(row => <CategoryCard key={row.category} row={row} siteId={siteId} />)}</div>
      <p className="hint">Working, breakdown and idle use the latest submitted or verified daily entry in the last {RECENT_DAYS} days, otherwise the status in Asset.</p>
    </section>
  );
}
