"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import type { FormState } from "@/app/form-state";
import { addMachines, type NewMachine } from "../actions";

type Row = NewMachine & { key: string };
const emptyRow = (typeId = ""): Row => ({ key: crypto.randomUUID(), typeId, registration: "", make: "", model: "", year: "" });
const TEXT = [["registration", "Serial or registration number", 40], ["make", "Make", 80], ["model", "Model or description", 160]] as const;

interface Props {
  types: { id: number; label: string }[];
  sites: { id: number; name: string }[];
  needsSite: boolean;
}

export function ManyForm({ types, sites, needsSite }: Props) {
  const [siteId, setSiteId] = useState("");
  // A fixed first key, so the server and the browser draw the same page.
  const [rows, setRows] = useState<Row[]>(() => [{ ...emptyRow(), key: "first" }]);
  const [result, setResult] = useState<FormState>({});
  const [pending, start] = useTransition();
  const set = (key: string, part: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        setResult({});
        start(async () => {
          try {
            const outcome = await addMachines(siteId ? Number(siteId) : null, rows.map(({ typeId, registration, make, model, year }) => ({ typeId, registration, make, model, year })));
            setResult(outcome);
            if (!outcome.error) setRows([emptyRow()]);
          } catch {
            setResult({ error: "Could not reach the server. What you typed is still here; try again." });
          }
        });
      }}
    >
      <label>
        Site
        <select value={siteId} onChange={(e) => setSiteId(e.target.value)} required={needsSite}>
          <option value="">No site</option>
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>

      {rows.map((row, index) => (
        <fieldset key={row.key} className="card grid2">
          <legend className="sr-only">Machine {index + 1}</legend>
          <label>
            Machine type
            <select value={row.typeId} onChange={(e) => set(row.key, { typeId: e.target.value })} required>
              <option value="" disabled>Choose</option>
              {types.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </label>
          {TEXT.map(([name, label, max]) => (
            <label key={name}>
              {label}
              <input value={row[name]} maxLength={max} autoComplete="off" onChange={(e) => set(row.key, { [name]: e.target.value })} />
            </label>
          ))}
          <label>
            Year
            <input type="number" min={1950} max={2100} value={row.year} onChange={(e) => set(row.key, { year: e.target.value })} />
          </label>
          {rows.length > 1 && (
            <button type="button" className="link link--danger" onClick={() => setRows(rows.filter((r) => r.key !== row.key))}>
              Remove machine {index + 1}
            </button>
          )}
        </fieldset>
      ))}

      <div className="panel__actions">
        <button type="button" className="button button--quiet" disabled={rows.length >= 50} onClick={() => setRows([...rows, emptyRow(rows.at(-1)?.typeId)])}>
          Another machine
        </button>
        <button type="submit" className="button" disabled={pending}>
          {pending ? "Saving…" : `Save ${rows.length === 1 ? "1 machine" : `${rows.length} machines`}`}
        </button>
      </div>
      {result.error && <p className="form__error" role="alert">{result.error}</p>}
      {result.message && <p className="form__done" role="status">{result.message} <Link href="/assets">Open the register</Link></p>}
    </form>
  );
}
