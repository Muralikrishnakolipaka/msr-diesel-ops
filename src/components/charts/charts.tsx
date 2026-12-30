/** Server-drawn charts. Every value is also text, so colour is never the only carrier; hover needs no script. */
import Link from "next/link";
import type { ReactNode } from "react";
import { DataTable } from "./data-table";
import { axisLabel, figure, percent, roundTop, spread } from "./figure";
import { ChartIcon, type IconName } from "./icons";
import { type Datum, RankBars } from "./rank-bars";

export { RankBars, type Datum };

const total = (data: readonly Datum[]) => data.reduce((s, d) => s + d.value, 0);
const largest = (data: readonly Datum[]) => Math.max(...data.map((d) => Math.abs(d.value)), 1);
const Name = ({ d }: { d: Datum }) => (d.href ? <Link href={d.href}>{d.label}</Link> : <>{d.label}</>);

export function ChartCard({ title, sub, icon, wide, className = "", children }: { title: string; sub?: string; icon?: IconName; wide?: boolean; className?: string; children: ReactNode }) {
  return (
    <figure className={`card chartcard ${wide ? "chartcard--wide" : ""} ${className}`}>
      <figcaption>{icon && <ChartIcon name={icon} />}<strong>{title}</strong>{sub && <span>{sub}</span>}</figcaption>
      {children}
    </figure>
  );
}

/** Upright bars on full-height tracks. The highest one stands out. */
export function Columns({ data, unit = "" }: { data: Datum[]; unit?: string }) {
  if (!data.length) return <p className="hint">Not enough data</p>;
  const most = largest(data);
  const all = total(data);
  const labelled = new Set(spread(data.length, /^\d{4}-/.test(data[0].label) ? 5 : 16));
  return (
    <div className="columns-scroll">
      <ul className={data.length > 16 ? "columns columns--many" : "columns"}>
        {data.map((d, i) => (
          <li key={d.label} className={d.value === most ? "is-peak" : undefined} data-tip={`${axisLabel(d.label)}\n${figure(d.value)}${unit}\n${percent(d.value, all)}% of ${figure(all)}${unit}`}>
            <span className="columns__value">{figure(d.value)}</span>
            <span className="columns__track"><i style={{ height: `${(Math.abs(d.value) / most) * 100}%` }} aria-hidden="true" /></span>
            <span className="columns__label">{labelled.has(i) ? d.href ? <Name d={d} /> : axisLabel(d.label) : <span className="sr-only">{d.label}</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface Line {
  label: string;
  values: number[];
}

/** One filled line, and optionally a dashed one on the same scale. The table under it carries every figure. */
export function AreaLine({ data, label, second }: { data: Datum[]; label: string; second?: Line }) {
  if (!data.length) return <p className="hint">Not enough data</p>;
  const values = [...data.map((d) => d.value), ...(second?.values ?? [])];
  const high = roundTop(Math.max(...values, 0));
  const low = Math.min(...values, 0) < 0 ? -roundTop(-Math.min(...values)) : 0;
  const x = (i: number) => (data.length === 1 ? 50 : (i / (data.length - 1)) * 100);
  const y = (v: number) => 100 - ((v - low) / (high - low)) * 100;
  const path = (list: number[]) => list.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  const main = path(data.map((d) => d.value));
  const ticks = spread(data.length, 6);
  return (
    <>
      {second && <p className="area__legend" aria-hidden="true"><span><i />{label}</span><span><i className="is-second" />{second.label}</span></p>}
      <div className="area" role="img" aria-label={`${label}${second ? ` and ${second.label.toLowerCase()}` : ""}, ${axisLabel(data[0].label)} to ${axisLabel(data[data.length - 1].label)}, highest ${figure(Math.max(...values))}`}>
        <div className="area__scale" aria-hidden="true"><span>{figure(high)}</span><span>{figure((high + low) / 2)}</span><span>{figure(low)}</span></div>
        <div className="area__plot">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {[0, 50, 100].map((at) => <path key={at} className="area__grid" d={`M0 ${at}H100`} />)}
            <path className="area__fill" d={`${main}L${x(data.length - 1)} ${y(low)}L${x(0)} ${y(low)}Z`} />
            {second && <path className="area__second" d={path(second.values)} />}
            <path className="area__line" d={main} />
          </svg>
          <div className="area__days">
            {data.map((d, i) => (
              <span key={d.label} style={{ left: `${x(i)}%`, width: `${100 / Math.max(1, data.length - 1)}%` }} data-tip={[axisLabel(d.label), `${label}: ${figure(d.value)}`, second && `${second.label}: ${figure(second.values[i])}`].filter(Boolean).join("\n")}>
                <i style={{ top: `${y(d.value)}%` }} />
              </span>
            ))}
          </div>
        </div>
        <div className="area__ends" aria-hidden="true">{ticks.map((i) => <span key={i} style={{ left: `${x(i)}%` }} className={i === 0 ? "is-first" : x(i) > 94 ? "is-last" : undefined}>{axisLabel(data[i].label)}</span>)}</div>
      </div>
      <details className="more">
        <summary>Show the figures</summary>
        <DataTable bare noun="figure" pageSize={10} columns={[{ label: "When", plain: true }, { label, numeric: true }, ...(second ? [{ label: second.label, numeric: true }] : [])]}
          rows={data.map((d, i) => ({ id: d.label, cells: [d.label, d.value, ...(second ? [second.values[i]] : [])] }))} />
      </details>
    </>
  );
}

/** A share of a whole on a dial, with the recent days under it. */
export function Gauge({ percent: share, label, days }: { percent: number | null; label: string; days: { date: string; percent: number | null }[] }) {
  if (share === null) return <p className="hint">Not enough data</p>;
  const tone = (p: number) => (p >= 90 ? "good" : p >= 60 ? "warn" : "bad");
  const arc = "M30.7 140A80 80 0 1 1 169.3 140";
  return (
    <>
      <div className="gauge">
        <svg viewBox="0 0 200 150" role="img" aria-label={`${share}% ${label}`}>
          <path className="gauge__track" d={arc} pathLength="100" />
          {share > 0 && <path className={`gauge__arc gauge__arc--${tone(share)}`} d={arc} pathLength="100" strokeDasharray={`${share} 200`} />}
          <g transform={`rotate(${share * 2.4 - 120} 100 100)`}><path className="gauge__needle" d="M97 100 100 44 103 100Z" /></g>
          <circle className="gauge__hub" cx="100" cy="100" r="7" />
        </svg>
        <p><strong>{share}%</strong><span>{label}</span></p>
      </div>
      <ul className="strip" aria-label="The last days">
        {days.map((d) => (
          <li key={d.date} data-tip={`${axisLabel(d.date)}\n${d.percent === null ? "No report expected" : `${d.percent}% of sites reported`}`}>
            <i className={d.percent === null ? "tone-none" : `tone-${tone(d.percent)}`} style={{ height: `${Math.max(16, d.percent ?? 0)}%` }} />
            <span className="sr-only">{d.date}: {d.percent ?? "none expected"}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Two to four figures along the foot of a card. */
export const Minis = ({ items }: { items: [string, string][] }) => <dl className="minis">{items.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;

export function Donut({ data, unit = "total", colors }: { data: Datum[]; unit?: string; colors?: Record<string, string> }) {
  const present = data.filter((d) => d.value > 0);
  const slices = present.length > 6 ? [...present.slice(0, 5), { label: "Other", value: total(present.slice(5)) }] : present;
  const sum = total(slices);
  if (!sum) return <p className="hint">Nothing to split.</p>;
  const shares = slices.map((d) => (d.value / sum) * 100);
  const color = (label: string, index: number) => colors?.[label] ?? `var(--series-${index + 1})`;
  return (
    <div className="pie">
      <div className="pie__chart">
        <svg viewBox="0 0 42 42" aria-hidden="true">
          {slices.map((d, i) => {
            const length = Math.max(shares[i] - (slices.length > 1 ? 0.8 : 0), 0.1);
            // Begin at twelve o'clock, after the slices before this one.
            const offset = 25 - shares.slice(0, i).reduce((s, v) => s + v, 0);
            return (
              <circle key={d.label} cx="21" cy="21" r="15.915" pathLength="100" stroke={color(d.label, i)} strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={offset} data-tip={`${d.label}\n${figure(d.value)} ${unit}\n${Math.round(shares[i])}%`} />
            );
          })}
        </svg>
        <p><strong>{figure(sum)}</strong><span>{unit}</span></p>
      </div>
      <ul>
        {slices.map((d, i) => (
          <li key={d.label} data-tip={`${d.label}\n${figure(d.value)} ${unit}\n${Math.round(shares[i])}%`}>
            <i style={{ background: color(d.label, i) }} aria-hidden="true" />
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
                {row.parts.filter((p) => p.value > 0).map((p) => <i key={p.label} className={`tone-${p.tone}`} style={{ width: `${(p.value / sum) * 100}%` }} data-tip={`${row.label}\n${p.label}: ${figure(p.value)}\n${percent(p.value, sum)}%`} />)}
              </span>
              <span className="stacks__text">{row.parts.map((p) => <span key={p.label}><i className={`tone-${p.tone}`} aria-hidden="true" />{p.label} {p.href && p.value > 0 ? <Link prefetch={false} href={p.href} aria-label={`${row.label}: ${p.value} ${p.label}`}><b>{figure(p.value)}</b></Link> : <b>{figure(p.value)}</b>}</span>)}</span>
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
                  <td key={c} data-tip={`${r}, ${c}\n${figure(count)}`} style={count ? { background: `color-mix(in srgb, var(--series-1) ${12 + (count / most) * 48}%, transparent)` } : undefined}>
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
