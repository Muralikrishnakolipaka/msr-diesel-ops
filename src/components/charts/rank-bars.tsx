"use client";

/** Ranked horizontal bars with each one's share. Sorts by size or name, and searches long lists. */
import Link from "next/link";
import { useState } from "react";
import { figure, percent } from "./figure";

export interface Datum {
  label: string;
  value: number;
  href?: string;
  /** Extra words for the tooltip. */
  note?: string;
}

const ORDERS = [["given", "As ranked"], ["high", "Highest first"], ["low", "Lowest first"], ["name", "Name A to Z"]] as const;

export function RankBars({ data, open = 8, share = true, of, prefix = "" }: { data: Datum[]; open?: number; share?: boolean; of?: number; prefix?: string }) {
  const [order, setOrder] = useState<(typeof ORDERS)[number][0]>("given");
  const [search, setSearch] = useState("");
  if (!data.length) return <p className="hint">Not enough data</p>;
  const most = of ?? Math.max(...data.map((d) => Math.abs(d.value)), 1);
  const sum = of ?? data.reduce((s, d) => s + d.value, 0);
  const wanted = search.trim().toLowerCase();
  const list = data.filter((d) => d.label.toLowerCase().includes(wanted));
  if (order === "high") list.sort((a, b) => b.value - a.value);
  if (order === "low") list.sort((a, b) => a.value - b.value);
  if (order === "name") list.sort((a, b) => a.label.localeCompare(b.label, "en-IN", { numeric: true }));
  const rows = (part: Datum[], from: number) => (
    <ol className="rank" start={from + 1}>
      {part.map((d, i) => (
        <li key={d.label} tabIndex={d.href ? undefined : 0} data-tip={[d.label, `${prefix}${figure(d.value)}`, share && `${percent(d.value, sum)}% of ${prefix}${figure(sum)}`, d.note].filter(Boolean).join("\n")}>
          <span className="rank__n" aria-hidden="true">{from + i + 1}</span>
          <span className="rank__name">{d.href ? <Link href={d.href}>{d.label}</Link> : d.label}</span>
          <span className="rank__value">{prefix}{figure(d.value)}{share && <small>{percent(d.value, sum)}%</small>}</span>
          <span className="rank__track" aria-hidden="true"><i style={{ width: `${(Math.abs(d.value) / most) * 100}%` }} /></span>
        </li>
      ))}
    </ol>
  );
  return (
    <>
      {data.length > 1 && (
        <div className="charttools">
          {data.length > open && <input type="search" value={search} placeholder="Search" aria-label="Search this chart" onChange={(e) => setSearch(e.target.value)} />}
          <select value={order} aria-label="Sort this chart" onChange={(e) => setOrder(e.target.value as typeof order)}>
            {ORDERS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
      )}
      {!list.length && <p className="hint">Nothing matches.</p>}
      {rows(list.slice(0, open), 0)}
      {list.length > open && <details className="more"><summary>Show all {list.length}</summary>{rows(list.slice(open), open)}</details>}
    </>
  );
}
