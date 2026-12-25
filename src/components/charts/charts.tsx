/** Server-drawn charts. Every value is also text, so colour is never the only carrier; hover needs no script. */
import Link from "next/link";
import type { ReactNode } from "react";
import { figure, percent } from "./figure";

export interface Datum {
  label: string;
  value: number;
  href?: string;
}

const total = (data: readonly Datum[]) => data.reduce((s, d) => s + d.value, 0);
const largest = (data: readonly Datum[]) => Math.max(...data.map((d) => Math.abs(d.value)), 1);
const Name = ({ d }: { d: Datum }) => (d.href ? <Link href={d.href}>{d.label}</Link> : <>{d.label}</>);

export function ChartCard({ title, sub, wide, children }: { title: string; sub?: string; wide?: boolean; children: ReactNode }) {
  return (
    <figure className={wide ? "card chartcard chartcard--wide" : "card chartcard"}>
      <figcaption><strong>{title}</strong>{sub && <span>{sub}</span>}</figcaption>
      {children}
    </figure>
  );
}

/** Ranked horizontal bars with each one's share. The first `open` are shown; the rest fold away. */
export function RankBars({ data, open = 8, share = true, of }: { data: Datum[]; open?: number; share?: boolean; of?: number }) {
  if (!data.length) return <p className="hint">Not enough data</p>;
  const most = of ?? largest(data);
  const sum = of ?? total(data);
  const rows = (list: Datum[], from: number) => (
    <ol className="rank" start={from + 1}>
      {list.map((d, i) => (
        <li key={d.label}>
          <span className="rank__n" aria-hidden="true">{from + i + 1}</span>
          <span className="rank__name"><Name d={d} /></span>
          <span className="rank__value">{figure(d.value)}{share && <small>{percent(d.value, sum)}%</small>}</span>
          <span className="rank__track" aria-hidden="true"><i style={{ width: `${(Math.abs(d.value) / most) * 100}%` }} /></span>
        </li>
      ))}
    </ol>
  );
  return (
    <>
      {rows(data.slice(0, open), 0)}
      {data.length > open && <details className="more"><summary>Show all {data.length}</summary>{rows(data.slice(open), open)}</details>}
    </>
  );
}

export function Columns({ data }: { data: Datum[] }) {
  if (!data.length) return <p className="hint">Not enough data</p>;
  const most = largest(data);
  return (
    <div className="columns-scroll">
      <ul className="columns">
        {data.map((d) => (
          <li key={d.label}>
            <span className="columns__value">{figure(d.value)}</span>
            <span className="columns__track"><i style={{ height: `${(Math.abs(d.value) / most) * 100}%` }} aria-hidden="true" /></span>
            <span className="columns__label"><Name d={d} /></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A smooth filled line. Points are HTML over the drawing, so they stay round at any width. */
export function AreaLine({ data, label }: { data: Datum[]; label: string }) {
  if (!data.length) return <p className="hint">Not enough data</p>;
  const high = Math.max(...data.map((d) => d.value), 0);
  const low = Math.min(...data.map((d) => d.value), 0);
  const x = (i: number) => (data.length === 1 ? 50 : (i / (data.length - 1)) * 100);
  const y = (v: number) => 96 - ((v - low) / (high - low || 1)) * 90;
  const path = data.map((d, i) => {
    if (!i) return `M${x(0)} ${y(d.value)}`;
    const mid = (x(i - 1) + x(i)) / 2;
    return `C${mid} ${y(data[i - 1].value)} ${mid} ${y(d.value)} ${x(i)} ${y(d.value)}`;
  }).join("");
  return (
    <>
      <div className="area" role="img" aria-label={`${label}, ${data[0].label} to ${data[data.length - 1].label}, highest ${figure(high)}`}>
        <div className="area__scale" aria-hidden="true"><span>{figure(high)}</span><span>{figure((high + low) / 2)}</span><span>{figure(low)}</span></div>
        <div className="area__plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="area__fill" d={`${path}L${x(data.length - 1)} 100L${x(0)} 100Z`} />
            <path className="area__line" d={path} />
          </svg>
          {data.map((d, i) => (
            <span key={d.label} className={i > data.length / 2 ? "area__point area__point--left" : "area__point"} style={{ left: `${x(i)}%`, top: `${y(d.value)}%` }} tabIndex={0}>
              <b>{d.label}<strong>{figure(d.value)}</strong></b>
            </span>
          ))}
        </div>
      </div>
      <p className="area__ends" aria-hidden="true"><span>{data[0].label}</span><span>{data[data.length - 1].label}</span></p>
      <details className="more">
        <summary>Show the figures</summary>
        <table className="table"><tbody>{data.map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td>{figure(d.value)}</td></tr>)}</tbody></table>
      </details>
    </>
  );
}

export function Donut({ data, unit = "total" }: { data: Datum[]; unit?: string }) {
  const present = data.filter((d) => d.value > 0);
  const slices = present.length > 6 ? [...present.slice(0, 5), { label: "Other", value: total(present.slice(5)) }] : present;
  const sum = total(slices);
  if (!sum) return <p className="hint">Nothing to split.</p>;
  const shares = slices.map((d) => (d.value / sum) * 100);
  return (
    <div className="pie">
      <div className="pie__chart">
        <svg viewBox="0 0 42 42" aria-hidden="true">
          {slices.map((d, i) => {
            const length = Math.max(shares[i] - (slices.length > 1 ? 0.8 : 0), 0.1);
            // Begin at twelve o'clock, after the slices before this one.
            const offset = 25 - shares.slice(0, i).reduce((s, v) => s + v, 0);
            return (
              <circle key={d.label} cx="21" cy="21" r="15.915" pathLength="100" stroke={`var(--series-${i + 1})`} strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={offset}>
                <title>{`${d.label}: ${figure(d.value)}`}</title>
              </circle>
            );
          })}
        </svg>
        <p><strong>{figure(sum)}</strong><span>{unit}</span></p>
      </div>
      <ul>
        {slices.map((d, i) => (
          <li key={d.label}>
            <i style={{ background: `var(--series-${i + 1})` }} aria-hidden="true" />
            <span><Name d={d} /></span>
            <strong>{figure(d.value)}</strong>
            <small>{Math.round(shares[i])}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface Stack {
  label: string;
  parts: { label: string; value: number; tone: "good" | "warn" | "bad" | "none"; href?: string }[];
}

/** One bar per row, split into states. */
export function Stacks({ data }: { data: Stack[] }) {
  return (
    <>
      <ul className="stacks">
        {data.map((row) => {
          const sum = row.parts.reduce((s, p) => s + p.value, 0) || 1;
          return (
            <li key={row.label}>
              <strong>{row.label}</strong>
              <span className="stacks__bar" aria-hidden="true">
                {row.parts.filter((p) => p.value > 0).map((p) => <i key={p.label} className={`tone-${p.tone}`} style={{ width: `${(p.value / sum) * 100}%` }} title={`${p.label}: ${p.value}`} />)}
              </span>
              <span className="stacks__text">{row.parts.map((p) => <span key={p.label}><i className={`tone-${p.tone}`} aria-hidden="true" />{p.label} <b>{figure(p.value)}</b></span>)}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Counts where two things cross, shaded by size. */
export function Matrix({ rows, columns, value, href }: { rows: string[]; columns: string[]; value: (row: string, column: string) => number; href?: (row: string, column: string) => string }) {
  const most = Math.max(...rows.flatMap((r) => columns.map((c) => value(r, c))), 1);
  return (
    <div className="scroll">
      <table className="matrix">
        <thead><tr><td />{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r}>
              <th scope="row">{r}</th>
              {columns.map((c) => {
                const count = value(r, c);
                return (
                  <td key={c} style={count ? { background: `color-mix(in srgb, var(--series-1) ${12 + (count / most) * 48}%, transparent)` } : undefined}>
                    {count ? href ? <Link href={href(r, c)}>{count}</Link> : count : <span aria-label="none">·</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
