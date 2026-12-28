"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import type { FormState } from "@/app/form-state";
import { CustomInputs } from "@/components/app/custom-inputs";
import type { CustomValues, FieldDefinition } from "@/features/fields/domain/custom";
import type { ReportInput } from "@/features/operations/application/input";
import type { ReportView } from "@/features/operations/application/reports";
import { meterKeyFor, meterRun, sum, totals } from "@/features/operations/domain/report";
import { closingStock } from "@/features/operations/domain/stock";
import { requestChange, saveReport } from "../../actions";
import { currentPlace } from "./place";

const NUMBERS = ["litres", "startMeter", "closeMeter", "run", "holes", "holeDepthFt", "trips", "tonnage"] as const;
type NumberField = (typeof NUMBERS)[number];
type Row = Record<NumberField, string> & {
  key: string; id: number | null; assetId: number | null; custom: CustomValues; vehicleTypeId: string; purpose: string; registration: string;
  meterUnit: "hours" | "km"; breakdown: boolean; remarks: string;
};
const HEAD = ["openingLitres", "received", "pricePerLitre", "tripsDay", "tripsNight", "tonnageDay", "tonnageNight"] as const;
type Fields = Record<(typeof HEAD)[number], string> & { remarks: string; reason: string; custom: CustomValues; lines: Row[] };

const str = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const num = (value: string) => (value.trim() === "" ? null : Number(value));

const emptyRow = (): Row => ({
  key: crypto.randomUUID(), id: null, assetId: null, custom: {}, vehicleTypeId: "", purpose: "", registration: "", litres: "", startMeter: "", closeMeter: "",
  run: "", meterUnit: "hours", holes: "", holeDepthFt: "", trips: "", tonnage: "", breakdown: false, remarks: "",
});

function fromReport(report: ReportView | null): Fields {
  return {
    openingLitres: str(report?.opening),
    received: str(report?.received),
    pricePerLitre: str(report?.pricePerLitre),
    tripsDay: str(report?.tripsDay),
    tripsNight: str(report?.tripsNight),
    tonnageDay: str(report?.tonnageDay),
    tonnageNight: str(report?.tonnageNight),
    remarks: report?.remarks ?? "",
    reason: "",
    custom: report?.custom ?? {},
    lines: (report?.lines ?? []).map((line) => ({
      ...emptyRow(),
      ...(Object.fromEntries(NUMBERS.map((name) => [name, str(line[name])])) as Record<NumberField, string>),
      key: String(line.id),
      id: line.id,
      assetId: line.assetId ?? null,
      custom: line.custom ?? {},
      vehicleTypeId: str(line.vehicleTypeId),
      purpose: line.purpose ?? "",
      registration: line.registration,
      meterUnit: line.meterUnit,
      breakdown: line.breakdown,
      remarks: line.remarks,
    })),
  };
}

const toLine = (row: Row): ReportInput["lines"][number] => ({
  id: row.id,
  assetId: row.vehicleTypeId ? row.assetId : null,
  custom: row.custom,
  vehicleTypeId: num(row.vehicleTypeId),
  purpose: row.vehicleTypeId ? null : row.purpose,
  registration: row.registration,
  litres: num(row.litres) ?? 0,
  startMeter: num(row.startMeter),
  closeMeter: num(row.closeMeter),
  run: num(row.run),
  meterUnit: row.meterUnit,
  holes: num(row.holes),
  holeDepthFt: num(row.holeDepthFt),
  trips: num(row.trips),
  tonnage: num(row.tonnage),
  breakdown: row.breakdown,
  remarks: row.remarks,
});

export interface ReportFormProps {
  siteId: number;
  date: string;
  report: ReportView | null;
  opening: number | null;
  asksOpening: boolean;
  lastClose: Record<string, number>;
  vehicleTypes: { id: number; label: string; active: boolean }[];
  canSubmit: boolean;
  /** The person may not change this themselves: the form becomes a request to the office. */
  asRequest: boolean;
  machines: { id: number; typeId: number | null; registration: string; label: string }[];
  customFields: FieldDefinition[];
}

/** Keeps the "saved" message while the fields reload with the saved ids and version. */
export function ReportForm(props: ReportFormProps) {
  const [result, setResult] = useState<FormState>({});
  return (
    <>
      <Editor key={props.report?.version ?? "new"} {...props} onResult={setResult} />
      {result.error && <p className="form__error" role="alert">{result.error}</p>}
      {result.message && <p className="form__done" role="status">{result.message}</p>}
    </>
  );
}

function Editor({ siteId, date, report, opening, asksOpening, lastClose, vehicleTypes, canSubmit, asRequest, machines, customFields, onResult }: ReportFormProps & { onResult: (r: FormState) => void }) {
  const [fields, setFields] = useState<Fields>(() => fromReport(report));
  const [restored, setRestored] = useState(false);
  const draftKey = `msr-report:${siteId}:${date}:${report?.version ?? 0}`;

  // What was typed survives a refresh or a dropped connection, until the server has it.
  useEffect(() => {
    const kept = localStorage.getItem(draftKey);
    if (!kept) return;
    setFields({ ...fromReport(report), ...(JSON.parse(kept) as Fields) });
    setRestored(true);
    // `report` is fixed for as long as this editor lives: a new version remounts it under a new key.
  }, [draftKey, report]);

  const change = (next: Fields) => {
    setFields(next);
    localStorage.setItem(draftKey, JSON.stringify(next));
  };
  const set = (name: (typeof HEAD)[number] | "remarks" | "reason", value: string) => change({ ...fields, [name]: value });
  const setRow = (key: string, part: Partial<Row>) =>
    change({ ...fields, lines: fields.lines.map((row) => (row.key === key ? { ...row, ...part } : row)) });

  const [, run, pending] = useActionState(async (_: null, submit: boolean) => {
    const input: ReportInput = {
      version: report?.version ?? null,
      ...(Object.fromEntries(HEAD.map((name) => [name, num(fields[name])])) as Record<(typeof HEAD)[number], number | null>),
      received: num(fields.received) ?? 0,
      openingLitres: asksOpening ? num(fields.openingLitres) : null,
      remarks: fields.remarks,
      reason: fields.reason,
      custom: fields.custom,
      lines: fields.lines.map(toLine),
    };
    try {
      const place = submit || asRequest ? await currentPlace() : null;
      const result = asRequest ? await requestChange(siteId, date, input, place) : await saveReport(siteId, date, input, submit, place);
      if (!result.error) localStorage.removeItem(draftKey);
      onResult(result);
    } catch {
      onResult({ error: "Could not reach the server. What you typed is kept on this phone; try again." });
    }
    return null;
  }, null);

  const lineFields = customFields.filter((f) => f.entity === "line");
  /** What choosing a machine from the register puts on a line. */
  const fromRegister = (row: Row, machine: ReportFormProps["machines"][number]): Partial<Row> => ({
    assetId: machine.id,
    registration: machine.registration,
    vehicleTypeId: str(machine.typeId) || row.vehicleTypeId,
    startMeter: row.startMeter || str(lastClose[meterKeyFor(machine.registration, machine.id)]),
  });
  const pick = (row: Row, id: number) => {
    const machine = machines.find((m) => m.id === id);
    setRow(row.key, machine ? fromRegister(row, machine) : { assetId: null });
  };

  const [ticked, setTicked] = useState<number[]>([]);
  const notListed = machines.filter((m) => !fields.lines.some((line) => line.assetId === m.id));
  const chosen = notListed.filter((m) => ticked.includes(m.id));
  const addTicked = () => {
    const added = chosen.map((machine) => {
      const row = emptyRow();
      return { ...row, ...fromRegister(row, machine) };
    });
    change({ ...fields, lines: [...fields.lines, ...added] });
    setTicked([]);
  };

  const lines = fields.lines.map(toLine);
  const all = totals(lines);
  const start = asksOpening ? (num(fields.openingLitres) ?? 0) : (opening ?? 0);
  const left = closingStock({ opening: start, received: sum([num(fields.received), report?.adjustment ?? 0]), used: all.used });

  const input = (label: string, value: string, onChange: (value: string) => void, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <label>
      {label}
      <input type="number" inputMode="decimal" step="any" min="0" value={value} onChange={(e) => onChange(e.target.value)} {...extra} />
    </label>
  );
  const words = { type: "text", inputMode: "text", min: undefined, step: undefined } as const;

  return (
    <form
      className="form"
      onSubmit={(event) => {
        event.preventDefault();
        const submit = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "submit";
        onResult({});
        startTransition(() => run(submit));
      }}
    >
      {restored && (
        <p className="notice-line" role="status">
          Showing what you had typed and not saved.{" "}
          <button type="button" className="link" onClick={() => { localStorage.removeItem(draftKey); setFields(fromReport(report)); setRestored(false); }}>
            Discard it
          </button>
        </p>
      )}

      <section className="card grid2">
        {asksOpening && input("Diesel in tank at start (L)", fields.openingLitres, (v) => set("openingLitres", v), { required: true })}
        {input("HSD received (L)", fields.received, (v) => set("received", v))}
        {input("Price per litre (optional)", fields.pricePerLitre, (v) => set("pricePerLitre", v))}
      </section>

      <h2>Issued to machines</h2>
      {fields.lines.map((row, index) => {
        const previous = lastClose[meterKeyFor(row.registration, row.assetId)];
        const worked = meterRun({ startMeter: num(row.startMeter), closeMeter: num(row.closeMeter), run: num(row.run) });
        const needsTyped = row.startMeter === "" || row.closeMeter === "";
        return (
          <fieldset key={row.key} className="card grid2">
            <legend className="sr-only">Line {index + 1}</legend>
            {machines.length > 0 && (
              <label className="wide">
                From the register
                <select value={row.assetId ?? ""} onChange={(e) => pick(row, Number(e.target.value))}>
                  <option value="">Not in the list</option>
                  {machines.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </label>
            )}
            <label>
              Machine
              <select value={row.vehicleTypeId} onChange={(e) => setRow(row.key, { vehicleTypeId: e.target.value })}>
                <option value="">No machine</option>
                {vehicleTypes.filter((t) => t.active || String(t.id) === row.vehicleTypeId).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
            {row.vehicleTypeId === ""
              ? input("Purpose (welding, …)", row.purpose, (v) => setRow(row.key, { purpose: v }), { ...words, required: true, maxLength: 80 })
              : input("Registration", row.registration, (v) => setRow(row.key, { registration: v }), {
                  ...words,
                  maxLength: 40,
                  readOnly: row.assetId !== null,
                  onBlur: () => { if (previous !== undefined && row.startMeter === "") setRow(row.key, { startMeter: String(previous) }); },
                })}
            {input("HSD (L)", row.litres, (v) => setRow(row.key, { litres: v }), { required: true })}
            <label>
              Meter in
              <select value={row.meterUnit} onChange={(e) => setRow(row.key, { meterUnit: e.target.value as Row["meterUnit"] })}>
                <option value="hours">Hours</option>
                <option value="km">Km</option>
              </select>
            </label>
            {input("Start (SMR)", row.startMeter, (v) => setRow(row.key, { startMeter: v }))}
            {input("Closing (CMR)", row.closeMeter, (v) => setRow(row.key, { closeMeter: v }))}
            {needsTyped
              ? input(`${row.meterUnit === "km" ? "Km" : "Hours"} worked, if no reading`, row.run, (v) => setRow(row.key, { run: v }))
              : <p className="hint">{worked.run === null ? "Closing is below start." : `${worked.run} ${row.meterUnit}`}</p>}
            {previous !== undefined && <p className="hint">Last closing: {previous}</p>}
            <details className="more" open={Boolean(row.trips || row.tonnage || row.holes || row.remarks || row.breakdown) || lineFields.some((f) => f.required && !f.archived)}>
              <summary>Trips, drilling, remarks</summary>
              <div className="grid2">
                {input("Trips", row.trips, (v) => setRow(row.key, { trips: v }), { step: 1 })}
                {input("Tonnage", row.tonnage, (v) => setRow(row.key, { tonnage: v }))}
                {input("Holes drilled", row.holes, (v) => setRow(row.key, { holes: v }), { step: 1 })}
                {input("Depth per hole (ft)", row.holeDepthFt, (v) => setRow(row.key, { holeDepthFt: v }))}
                {input("Remarks", row.remarks, (v) => setRow(row.key, { remarks: v }), { ...words, maxLength: 500 })}
                <label className="check">
                  <input type="checkbox" checked={row.breakdown} onChange={(e) => setRow(row.key, { breakdown: e.target.checked })} />
                  Breakdown
                </label>
                <CustomInputs fields={lineFields} values={row.custom} onChange={(custom) => setRow(row.key, { custom })} />
              </div>
            </details>
            <button type="button" className="link link--danger" onClick={() => change({ ...fields, lines: fields.lines.filter((l) => l.key !== row.key) })}>
              Remove line {index + 1}
            </button>
          </fieldset>
        );
      })}
      <button type="button" className="button button--quiet" onClick={() => change({ ...fields, lines: [...fields.lines, emptyRow()] })}>
        Add a line
      </button>
      {notListed.length > 0 && (
        <details className="more card">
          <summary>Add several vehicles at once</summary>
          <div className="grid2">
            {notListed.map((m) => (
              <label key={m.id} className="check">
                <input
                  type="checkbox"
                  checked={ticked.includes(m.id)}
                  onChange={(e) => setTicked(e.target.checked ? [...ticked, m.id] : ticked.filter((id) => id !== m.id))}
                />
                {m.label}
              </label>
            ))}
            <button type="button" className="button button--quiet" disabled={chosen.length === 0} onClick={addTicked}>
              Add {chosen.length || ""} {chosen.length === 1 ? "line" : "lines"}
            </button>
          </div>
        </details>
      )}

      <h2>Day and night totals</h2>
      <section className="card grid2">
        {input("Trips, day", fields.tripsDay, (v) => set("tripsDay", v), { step: 1 })}
        {input("Trips, night", fields.tripsNight, (v) => set("tripsNight", v), { step: 1 })}
        {input("Tonnage, day", fields.tonnageDay, (v) => set("tonnageDay", v))}
        {input("Tonnage, night", fields.tonnageNight, (v) => set("tonnageNight", v))}
      </section>
      <CustomInputs fields={customFields.filter((f) => f.entity === "report")} values={fields.custom} onChange={(custom) => change({ ...fields, custom })} />
      <label>
        Remarks
        <textarea value={fields.remarks} maxLength={2000} rows={3} onChange={(e) => set("remarks", e.target.value)} />
      </label>

      <dl className="stock card" aria-live="polite">
        <div><dt>Opening</dt><dd>{asksOpening || opening !== null ? start : "—"}</dd></div>
        <div><dt>Received</dt><dd>{num(fields.received) ?? 0}</dd></div>
        <div><dt>Used</dt><dd>{all.used}</dd></div>
        <div className={left < 0 ? "stock__short" : undefined}><dt>Balance</dt><dd>{left}</dd></div>
      </dl>
      <p className="hint">Lines: {all.trips} trips, {all.tonnage} tonnes.</p>

      {(asRequest || (report && report.status !== "draft")) &&
        input(asRequest ? "Why is this change needed?" : "Why are you changing this report?", fields.reason, (v) => set("reason", v), { ...words, required: true, maxLength: 300 })}

      <div className="panel__actions">
        {asRequest ? (
          <button type="submit" className="button" disabled={pending}>
            {pending ? "Sending…" : "Send for approval"}
          </button>
        ) : (
          <>
            <button type="submit" className={canSubmit ? "button button--quiet" : "button"} disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </button>
            {canSubmit && (
              <button type="submit" value="submit" className="button" disabled={pending}>Save and submit</button>
            )}
          </>
        )}
      </div>
    </form>
  );
}
