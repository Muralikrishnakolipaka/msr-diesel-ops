/** Every category of vehicle and machine on one row. Each count opens the vehicles it stands for. */
import Link from "next/link";
import { fleetRegister, RECENT_DAYS } from "@/features/analytics/application/fleet-register";
import type { AccessScope } from "@/features/identity/domain/access";
import { DOCUMENT_KEYS } from "@/features/plant/domain/expiry";
import { type FleetFilter, type FleetRow, fleetSummary, type MachineState, PAPER_KEYS, PAPER_NAMES, PAPER_STATES, STATES } from "@/features/plant/domain/fleet-summary";
import { db } from "@/infrastructure/db";

const TONE = { expired: "bad", due: "warn", ok: "good", missing: "none" } as const;

export async function FleetTable({ scope, siteId, download }: { scope: AccessScope; siteId?: number; download: boolean }) {
  const { rows, all } = fleetSummary(await fleetRegister(db(), scope, siteId));
  if (!all.total) return null;
  const link = (filter: FleetFilter) => `/analytics/vehicles?${new URLSearchParams(Object.entries({ ...filter, site: siteId ? String(siteId) : "" }).filter(([, v]) => v))}`;
  const Count = ({ value, filter, words, tone }: { value: number; filter: FleetFilter; words: string; tone?: string }) =>
    value ? <Link className={tone ? `count count--${tone}` : "count"} href={link(filter)} aria-label={`${value} ${words}`} data-tip={`${value} ${words}`}>{value}</Link> : <span className="count count--zero">0</span>;
  // Shown only when a machine really has no usable status, so the columns always add up to the total.
  const states = (Object.keys(STATES) as MachineState[]).filter((s) => s !== "unset" || all.states.unset > 0);
  const state = (r: FleetRow, s: MachineState, type?: string) =>
    <Count value={r.states[s]} filter={{ type, state: s }} words={`${STATES[s].toLowerCase()}, ${r.category}`} tone={s === "breakdown" ? "bad" : s === "working" ? "good" : undefined} />;
  const papers = (r: FleetRow, doc: (typeof DOCUMENT_KEYS)[number], type?: string) => (
    <span className="fleet__papers">{PAPER_KEYS.filter((p) => r.papers[doc][p] > 0).map((p) => <Count key={p} value={r.papers[doc][p]} filter={{ type, doc, paper: p }} words={`${PAPER_NAMES[doc].toLowerCase()} ${PAPER_STATES[p].toLowerCase()}, ${r.category}`} tone={TONE[p]} />)}</span>
  );
  const row = (r: FleetRow, type?: string) => (
    <tr key={r.category}>
      <th scope="row">{r.category}</th>
      <td><Count value={r.total} filter={{ type }} words={`in ${r.category}`} /></td>
      {states.map((s) => <td key={s}>{state(r, s, type)}</td>)}
      {DOCUMENT_KEYS.map((doc) => <td key={doc}>{papers(r, doc, type)}</td>)}
    </tr>
  );
  /** The same figures on a phone: one line a category, its documents a press away. */
  const fold = (r: FleetRow, type?: string) => (
    <details key={r.category} open={!type}>
      <summary><b>{r.category}</b><span>{r.total} · {r.states.working} working{r.states.breakdown > 0 && <em> · {r.states.breakdown} down</em>}</span></summary>
      <dl>
        <div><dt>Total</dt><dd><Count value={r.total} filter={{ type }} words={`in ${r.category}`} /></dd></div>
        {states.map((s) => <div key={s}><dt>{STATES[s]}</dt><dd>{state(r, s, type)}</dd></div>)}
      </dl>
      <dl className="fleet__docs">{DOCUMENT_KEYS.map((doc) => <div key={doc}><dt>{PAPER_NAMES[doc]}</dt><dd>{papers(r, doc, type)}</dd></div>)}</dl>
    </details>
  );
  return (
    <section className="card fleet" aria-labelledby="fleet-title">
      <div className="fleet__head">
        <h2 id="fleet-title">Vehicles and machinery</h2>
        <ul className="fleet__key" aria-label="Colours of the document counts">{PAPER_KEYS.map((p) => <li key={p}><i className={`tone-${TONE[p]}`} aria-hidden="true" />{PAPER_STATES[p]}</li>)}</ul>
        {download && <a className="button button--quiet button--small" href={`/analytics/reports/excel?show=fleet${siteId ? `&site=${siteId}` : ""}`}>Excel</a>}
      </div>
      <div className="fleet__folds">{fold(all)}{rows.map((r) => fold(r, r.category))}</div>
      <div className="scroll fleet__wide">
        <table className="table fleet__table">
          <thead><tr><th scope="col">Category</th><th scope="col">Total</th>{states.map((s) => <th key={s} scope="col">{STATES[s]}</th>)}{DOCUMENT_KEYS.map((doc) => <th key={doc} scope="col">{PAPER_NAMES[doc]}</th>)}</tr></thead>
          <tbody>{rows.map((r) => row(r, r.category))}</tbody>
          <tfoot>{row(all)}</tfoot>
        </table>
      </div>
      <p className="hint">Press a count to see its vehicles. Working and breakdown come from the latest daily entry in the last {RECENT_DAYS} days, otherwise from the status in Machines.</p>
    </section>
  );
}
