"use client";

/** Ranked horizontal bars with each one's share. Sorts by size or name, and searches long lists. */
import Link from "next/link";
import type React from "react";
import { useState } from "react";
import { figure, percent } from "./figure";

export interface Datum {
  label: string;
  value: number;
  href?: string;
  /** A few more words, under the name and in the tooltip. */
  note?: string;
}

/** Two letters and a steady pale tint, so a name keeps its mark wherever it is ranked. */
const mark = (label: string) => {
  const words = label.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return { letters: ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? words[0]?.[1] ?? "")).toUpperCase(), tint: ([...label].reduce((n, c) => n + c.codePointAt(0)!, 0) % 6) + 1 };
};

const ORDERS = [["given", "As ranked"], ["high", "Highest first"], ["low", "Lowest first"], ["name", "Name A to Z"]] as const;

export function RankBars({ data, open = 8, share = true, of, prefix = "", marks = true }: { data: Datum[]; open?: number; share?: boolean; of?: number; prefix?: string; marks?: boolean }) {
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
    <ol className={marks ? "rank" : "rank rank--plain"} start={from + 1}>
      {part.map((d, i) => (
        <li key={d.label} tabIndex={d.href ? undefined : 0} data-tip={[d.label, `${prefix}${figure(d.value)}`, share && `${percent(d.value, sum)}% of ${prefix}${figure(sum)}`, d.note].filter(Boolean).join("\n")}>
          <span className="rank__n" aria-hidden="true">{from + i + 1}</span>
          {marks && <span className="rank__mark" aria-hidden="true" style={{ "--tint": `var(--series-${mark(d.label).tint})` } as React.CSSProperties}>{mark(d.label).letters}</span>}
          <span className="rank__name"><b>{d.href ? <Link href={d.href}>{d.label}</Link> : d.label}</b>{d.note && <small>{d.note}</small>}</span>
          <span className="rank__value">{prefix}{figure(d.value)}{share && <small>{percent(d.value, sum)}%</small>}</span>
          <span className="rank__track" aria-hidden="true">{d.value !== 0 && <i style={{ width: `${(Math.abs(d.value) / most) * 100}%` }} />}</span>
        </li>
      ))}
    </ol>
  );
  return (
    <>
      {data.length > 2 && (
        <div className={data.length > open ? "charttools" : "charttools charttools--corner"}>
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
