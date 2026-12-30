"use client";

/** A table that sorts on any column, searches every cell and pages. The rows are what the server allowed. */
import Link from "next/link";
import { useMemo, useState } from "react";

export interface Column {
  label: string;
  numeric?: boolean;
  /** A year or other number that must not get thousands separators. */
  plain?: boolean;
}

export interface TableRow {
  id: string;
  cells: (string | number | null)[];
  href?: string;
}

interface Props {
  columns: Column[];
  rows: TableRow[];
  /** What one row is, for the count: "machine". */
  noun: string;
  sort?: { column: number; down?: boolean };
  pageSize?: number;
  /** Without its own card, for a table already inside one. */
  bare?: boolean;
}

const show = (value: string | number | null, plain?: boolean) => (value === null || value === "" ? "—" : typeof value === "number" && !plain ? value.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : value);

export function DataTable({ columns, rows, noun, sort: first, pageSize = 25, bare }: Props) {
  const [sort, setSort] = useState(first ?? null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [chosen, setChosen] = useState<Record<number, string>>({});
  // A column of repeating words (site, type, status) gets its own filter.
  const filters = useMemo(() => columns.flatMap((column, i) => {
    if (column.numeric) return [];
    const values = [...new Set(rows.map((r) => String(r.cells[i] ?? "")).filter(Boolean))];
    return values.length > 1 && values.length <= 30 && values.length < rows.length ? [{ i, label: column.label, values: values.sort((a, b) => a.localeCompare(b, "en-IN", { numeric: true })) }] : [];
  }), [columns, rows]);

  const found = useMemo(() => {
    const wanted = search.trim().toLowerCase();
    const list = rows.filter((r) => (!wanted || r.cells.some((c) => String(c ?? "").toLowerCase().includes(wanted)))
      && Object.entries(chosen).every(([i, value]) => !value || String(r.cells[Number(i)] ?? "") === value));
    if (!sort) return list;
    const way = sort.down ? -1 : 1;
    return list.sort((a, b) => {
      const x = a.cells[sort.column];
      const y = b.cells[sort.column];
      // Blanks stay at the bottom whichever way the column runs.
      const blank = Number(x === null || x === "") - Number(y === null || y === "");
      if (blank) return blank;
      return way * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "en-IN", { numeric: true }));
    });
  }, [rows, search, sort, chosen]);

  const pages = Math.max(1, Math.ceil(found.length / pageSize));
  const at = Math.min(page, pages - 1);

  return (
    <div className={bare ? "datatable" : "card datatable"}>
      <div className="datatable__tools">
        <input type="search" value={search} placeholder="Search this table" aria-label="Search this table" onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
        {filters.map((f) => (
          <select key={f.label} aria-label={`Filter by ${f.label}`} value={chosen[f.i] ?? ""} onChange={(e) => { setChosen({ ...chosen, [f.i]: e.target.value }); setPage(0); }}>
            <option value="">{f.label}: all</option>
            {f.values.map((v) => <option key={v}>{v}</option>)}
          </select>
        ))}
        <p className="hint" role="status">{found.length} {noun}{found.length === 1 ? "" : "s"}{found.length !== rows.length && ` of ${rows.length}`}</p>
      </div>
      <div className="scroll">
        <table className="table">
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={c.label} className={c.numeric ? "num" : undefined} aria-sort={sort?.column === i ? (sort.down ? "descending" : "ascending") : undefined}>
                  <button type="button" onClick={() => { setSort({ column: i, down: sort?.column === i ? !sort.down : c.numeric }); setPage(0); }}>
                    {c.label}<span aria-hidden="true">{sort?.column === i ? (sort.down ? "↓" : "↑") : "↕"}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {found.slice(at * pageSize, (at + 1) * pageSize).map((row) => (
              <tr key={row.id}>
                {row.cells.map((cell, i) => (
                  <td key={columns[i].label} data-tip={String(cell ?? "").length > 28 ? String(cell) : undefined} data-label={columns[i].label} className={columns[i].numeric ? "num" : undefined}>
                    {i === 0 && row.href ? <Link href={row.href}>{show(cell, columns[i].plain)}</Link> : show(cell, columns[i].plain)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="datatable__pages">
          <button type="button" className="button button--quiet button--small" disabled={at === 0} onClick={() => setPage(at - 1)}>Previous</button>
          <span className="hint">Page {at + 1} of {pages}</span>
          <button type="button" className="button button--quiet button--small" disabled={at === pages - 1} onClick={() => setPage(at + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
