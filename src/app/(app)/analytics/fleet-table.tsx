/** Fleet category cards and the existing document compliance breakdown. */
import Link from "next/link";
import { ChartIcon } from "@/components/charts/icons";
import { fleetRegister, RECENT_DAYS } from "@/features/analytics/application/fleet-register";
import type { AccessScope } from "@/features/identity/domain/access";
import { DOCUMENT_KEYS } from "@/features/plant/domain/expiry";
import { type FleetFilter, type FleetRow, fleetSummary, PAPER_KEYS, PAPER_NAMES, PAPER_STATES, STATES } from "@/features/plant/domain/fleet-summary";
import { db } from "@/infrastructure/db";

const TONE = { expired: "bad", due: "warn", ok: "good", missing: "none" } as const;
const CARD_STATES = ["working", "breakdown", "idle"] as const;

export async function FleetTable({ scope, siteId, download }: { scope: AccessScope; siteId?: number; download: boolean }) {
  return <FleetCards {...fleetSummary(await fleetRegister(db(), scope, siteId))} siteId={siteId} download={download} />;
}

/** Uses the same authorised fleet summary for every number and drill-down. */
export function FleetCards({ rows, all, siteId, download }: { rows: FleetRow[]; all: FleetRow; siteId?: number; download: boolean }) {
  if (!all.total) return null;
  const link = (filter: FleetFilter) => `/analytics/vehicles?${new URLSearchParams(Object.entries({ ...filter, site: siteId ? String(siteId) : "" }).filter(([, v]) => v))}`;
  const Count = ({ value, filter, words, tone }: { value: number; filter: FleetFilter; words: string; tone?: string }) =>
    value ? <Link prefetch={false} className={tone ? `count count--${tone}` : "count"} href={link(filter)} aria-label={`${value} ${words}`} data-tip={`${value} ${words}`}>{value}</Link> : <span className="count count--zero">0</span>;

  const card = (r: FleetRow, type?: string) => (
    <article key={r.category} className={`fleet__card${type === undefined ? " fleet__card--all" : ""}`}>
      <div className="fleet__card-head">
        <h3><ChartIcon name="machine" />{r.category}</h3>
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
  const papers = (r: FleetRow, doc: (typeof DOCUMENT_KEYS)[number], type?: string) => (
    <span className="fleet__papers">{PAPER_KEYS.filter((p) => r.papers[doc][p] > 0).map((p) => <Count key={p} value={r.papers[doc][p]} filter={{ type, doc, paper: p }} words={`${PAPER_NAMES[doc].toLowerCase()} ${PAPER_STATES[p].toLowerCase()}, ${r.category}`} tone={TONE[p]} />)}</span>
  );
  const row = (r: FleetRow, type?: string) => (
    <tr key={r.category}>
      <th scope="row">{r.category}</th>
      {DOCUMENT_KEYS.map((doc) => <td key={doc}>{papers(r, doc, type)}</td>)}
    </tr>
  );
  const fold = (r: FleetRow, type?: string) => (
    <details key={r.category} open={!type}>
      <summary><b>{r.category}</b><span>{r.total} vehicles</span></summary>
      <dl className="fleet__docs">{DOCUMENT_KEYS.map((doc) => <div key={doc}><dt>{PAPER_NAMES[doc]}</dt><dd>{papers(r, doc, type)}</dd></div>)}</dl>
    </details>
  );
  return (
    <section className="fleet" aria-labelledby="fleet-title">
      <div className="fleet__head">
        <h2 id="fleet-title">Vehicles and machinery</h2>
        {download && <a className="button button--quiet button--small" href={`/analytics/reports/excel?show=fleet${siteId ? `&site=${siteId}` : ""}`}>Excel</a>}
      </div>
      <div className="fleet__cards">{card(all)}{rows.map((r) => card(r, r.category))}</div>
      <p className="hint">Select a count to see its vehicles. Working and breakdown use the latest daily entry in the last {RECENT_DAYS} days, otherwise the status in Machines.</p>
      <details className="card fleet__compliance">
        <summary>Document compliance</summary>
        <ul className="fleet__key" aria-label="Colours of the document counts">{PAPER_KEYS.map((p) => <li key={p}><i className={`tone-${TONE[p]}`} aria-hidden="true" />{PAPER_STATES[p]}</li>)}</ul>
        <div className="fleet__folds">{fold(all)}{rows.map((r) => fold(r, r.category))}</div>
        <div className="scroll fleet__wide">
          <table className="table fleet__table">
            <thead><tr><th scope="col">Category</th>{DOCUMENT_KEYS.map((doc) => <th key={doc} scope="col">{PAPER_NAMES[doc]}</th>)}</tr></thead>
            <tbody>{rows.map((r) => row(r, r.category))}</tbody>
            <tfoot>{row(all)}</tfoot>
          </table>
        </div>
      </details>
    </section>
  );
}
