"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ChevronDown } from "lucide-react";
import type { FormState } from "@/app/form-state";
import { CustomInputs } from "@/components/app/custom-inputs";
import type { CustomValues, FieldDefinition } from "@/features/fields/domain/custom";
import type { ReportInput } from "@/features/operations/application/input";
import type { ReportView } from "@/features/operations/application/reports";
import { meterKeyFor, meterKeyForLine, meterRun, sum, totals, vehicleKeys, hasDuplicateVehicles, duplicateVehicleMessage, hasSerial, crusherRoles, crusherRoleLabel, crusherNameKey, type CrusherRole, type VehicleCategory } from "@/features/operations/domain/report";
import { closingStock } from "@/features/operations/domain/stock";
import { assignedEntry, dprCoverage, isNoWork, NO_WORK, type AssignedMachine } from "@/features/operations/domain/dpr";
import { requestChange, saveReport } from "../../actions";
import { currentPlace } from "./place";

const NUMBERS = ["litres", "startMeter", "closeMeter", "run", "holes", "holeDepthFt", "trips", "tonnage"] as const;
type NumberField = (typeof NUMBERS)[number];
type Row = Record<NumberField, string> & {
  key: string; id: number | null; assetId: number | null; custom: CustomValues; vehicleTypeId: string; purpose: string; registration: string;
  vehicleCategory: "" | VehicleCategory;
  manualMode: boolean; manualVehicleName: string; crusherGroup: string; crusherRole: CrusherRole | null; groupToken: string;
  meterUnit: "hours" | "km"; breakdown: boolean; remarks: string; shift: "" | "day" | "night";
};
const HEAD = ["openingLitres", "usedLitres", "balanceLitres", "received", "pricePerLitre", "tripsDay", "tripsNight", "tonnageDay", "tonnageNight"] as const;
type Fields = Record<(typeof HEAD)[number], string> & { remarks: string; reason: string; custom: CustomValues; lines: Row[] };

const str = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));
const num = (value: string) => (value.trim() === "" ? null : Number(value));

const emptyRow = (): Row => ({
  key: crypto.randomUUID(), manualMode: false, manualVehicleName: "", crusherGroup: "", crusherRole: null, groupToken: "", id: null, assetId: null, custom: {}, vehicleTypeId: "", purpose: "", registration: "", litres: "", startMeter: "", closeMeter: "",
  run: "", meterUnit: "hours", holes: "", holeDepthFt: "", trips: "", tonnage: "", breakdown: false, remarks: "", shift: "", vehicleCategory: "",
});

function fromReport(report: ReportView | null, firstDay: boolean, previousPrice: ReportFormProps["previousPrice"]): Fields {
  return {
    openingLitres: str(firstDay ? report?.opening : report?.openingTyped),
    usedLitres: str(report?.usedTyped),
    balanceLitres: str(report?.balanceTyped),
    received: str(report?.received),
    pricePerLitre: str(report ? report.pricePerLitre : previousPrice?.pricePerLitre),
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
      manualMode: Boolean(line.manualVehicleName),
      manualVehicleName: line.manualVehicleName ?? "",
      crusherGroup: line.crusherGroup ?? "",
      crusherRole: line.crusherRole ?? null,
      groupToken: line.crusherGroup ? "group:" + crusherNameKey(line.crusherGroup) : "",
      meterUnit: line.meterUnit,
      breakdown: line.breakdown,
      remarks: line.remarks,
      shift: line.shift ?? "",
      vehicleCategory: line.vehicleCategory ?? "",
    })),
  };
}

const toLine = (row: Row): ReportInput["lines"][number] => ({
  id: row.id,
  assetId: row.assetId,
  custom: row.custom,
  vehicleTypeId: num(row.vehicleTypeId),
  purpose: row.vehicleTypeId || row.assetId !== null || row.id === null ? null : row.purpose || null,
  registration: row.registration,
  manualVehicleName: row.manualMode ? row.manualVehicleName.trim() || null : null,
  crusherGroup: row.crusherRole ? row.crusherGroup.trim() : null,
  crusherRole: row.crusherRole,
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
  shift: row.shift || null,
  vehicleCategory: row.vehicleTypeId || row.assetId !== null || row.manualMode || row.crusherRole ? row.vehicleCategory || null : null,
});

// A group is one mobile card, not four independent accordion entries.
const entryKey = (row: Row) => row.crusherRole ? `crusher:${row.groupToken}` : `vehicle:${row.key}`;
const entryId = (key: string) => `report-entry-${encodeURIComponent(key)}`;
const requiredEntryMissing = (row: Row) => row.crusherRole
  ? row.crusherRole === "fuel" && (!row.crusherGroup.trim() || row.litres === "" || !row.vehicleCategory)
  : row.manualMode
    ? !row.manualVehicleName.trim() || !hasSerial(row.registration) || !row.vehicleCategory
    : row.assetId !== null || row.vehicleTypeId !== ""
      ? !row.vehicleCategory
      : !(row.id !== null && row.purpose);

/** Keep entered/saved rows and add only the roster entries which are still missing. */
const fillFromRegister = (row: Row, machine: AssignedMachine, lastClose: Record<string, number>): Partial<Row> => ({
  assetId: machine.id,
  manualMode: false, manualVehicleName: "",
  vehicleCategory: machine.id === row.assetId ? row.vehicleCategory : "",
  purpose: "",
  registration: machine.registration,
  vehicleTypeId: str(machine.typeId),
  startMeter: machine.id === row.assetId ? row.startMeter : str(lastClose[meterKeyFor(machine.registration, machine.id)]),
  ...(machine.id === row.assetId ? {} : { closeMeter: "", run: "" }),
});
function withRoster(fields: Fields, machines: AssignedMachine[], lastClose: Record<string, number>): Fields {
  const missing = machines.filter(machine => !assignedEntry(machine, machines, fields.lines));
  return { ...fields, lines: [...fields.lines, ...missing.map(machine => {
    const row = emptyRow();
    return { ...row, key: `roster:${machine.id}`, ...fillFromRegister(row, machine, lastClose) };
  })] };
}
/** A prefilled but untouched registered row is not a saved draft entry. */
const untouched = (row: Row, lastClose: Record<string, number>) => row.id === null && row.assetId !== null && !row.crusherRole
  && !row.vehicleCategory && !row.remarks.trim() && !row.breakdown && !row.shift && Object.values(row.custom).every(v => !v)
  && NUMBERS.every(name => name === "startMeter" ? row[name] === str(lastClose[meterKeyFor(row.registration, row.assetId)]) : row[name] === "");

function EntrySummary({ label, category, litres, shared, expanded, onToggle, status }: {
  label: string; category: Row["vehicleCategory"]; litres: string; shared?: boolean; expanded: boolean; onToggle: () => void; status?: string;
}) {
  return (
    <button type="button" className="entry-summary" aria-expanded={expanded} onClick={onToggle}>
      <span className="entry-summary__info">
        <strong>{label}</strong>
        <span className="entry-summary__meta">
          <span>{category === "own" ? "Own" : category === "hire" ? "Hire" : "Category not selected"}</span>
          <span>{shared ? "Shared HSD" : "HSD"}: {litres === "" ? "—" : `${litres} L`}</span>{status && <span className="dpr-entry-status">{status}</span>}
        </span>
      </span>
      <ChevronDown size={20} aria-hidden="true" />
    </button>
  );
}

export interface ReportFormProps {
  siteId: number;
  date: string;
  report: ReportView | null;
  opening: number | null;
  previousPrice: { pricePerLitre: number; date: string } | null;
  asksOpening: boolean;
  lastClose: Record<string, number>;
  vehicleTypes: { id: number; label: string; active: boolean }[];
  canSubmit: boolean;
  /** The person may not change this themselves: the form becomes a request to the office. */
  asRequest: boolean;
  machines: AssignedMachine[];
  customFields: FieldDefinition[];
}

/** Keeps the "saved" message while the fields reload with the saved ids and version. */
export function ReportForm(props: ReportFormProps) {
  const [result, setResult] = useState<FormState>({});
  return <Editor key={`${props.siteId}:${props.date}:${props.report?.version ?? "new"}`} {...props} result={result} onResult={setResult} />;
}

function Editor({ siteId, date, report, opening, previousPrice, asksOpening, lastClose, vehicleTypes, canSubmit, asRequest, machines, customFields, result, onResult }: ReportFormProps & { result: FormState; onResult: (r: FormState) => void }) {
  const initialFields = () => withRoster(fromReport(report, asksOpening, previousPrice), machines, lastClose);
  const [fields, setFields] = useState<Fields>(initialFields);
  const [restored, setRestored] = useState(false);
  const [activeEntry, setActiveEntry] = useState<string | null>(() => {
    const incomplete = fields.lines.find(requiredEntryMissing);
    return incomplete ? entryKey(incomplete) : null;
  });
  const scrollEntry = useRef<string | null>(null);

  const openEntry = (key: string) => {
    scrollEntry.current = key;
    setActiveEntry(key);
  };
  const toggleEntry = (key: string) => setActiveEntry(current => current === key ? null : key);
  useEffect(() => {
    if (!activeEntry || scrollEntry.current !== activeEntry) return;
    scrollEntry.current = null;
    const card = document.getElementById(entryId(activeEntry));
    // Desktop retains its full table, without accordion-driven scrolling.
    if (card?.querySelector(".entry-summary")?.getClientRects().length) {
      card.scrollIntoView({ block: "start" });
    }
  }, [activeEntry]);
  const draftKey = `msr-report:${siteId}:${date}:${report?.version ?? 0}`;

  // What was typed survives a refresh or a dropped connection, until the server has it.
  useEffect(() => {
    const kept = localStorage.getItem(draftKey);
    if (!kept) return;
    try {
      const saved = JSON.parse(kept) as Fields;
      const next = withRoster({ ...fromReport(report, asksOpening, previousPrice), ...saved, lines: saved.lines.map(row => ({ ...emptyRow(), ...row })) }, machines, lastClose);
      setFields(next);
      const incomplete = next.lines.find(requiredEntryMissing);
      setActiveEntry(incomplete ? entryKey(incomplete) : null);
      setRestored(true);
    } catch { localStorage.removeItem(draftKey); }
    // `report` is fixed for as long as this editor lives: a new version remounts it under a new key.
  }, [draftKey, report, asksOpening, previousPrice, machines, lastClose]);

  const change = (next: Fields) => {
    setFields(next);
    localStorage.setItem(draftKey, JSON.stringify(next));
  };
  const removeEntry = (key: string) => {
    change({ ...fields, lines: fields.lines.filter(row => entryKey(row) !== key) });
    setActiveEntry(current => current === key ? null : current);
  };
  const addVehicle = () => {
    const row = emptyRow();
    change({ ...fields, lines: [...fields.lines, row] });
    openEntry(entryKey(row));
  };
  const set = (name: (typeof HEAD)[number] | "remarks" | "reason", value: string) => change({ ...fields, [name]: value });
  const setRow = (key: string, part: Partial<Row>) =>
    change({ ...fields, lines: fields.lines.map((row) => (row.key === key ? { ...row, ...part } : row)) });

  const [, run, pending] = useActionState(async (_: null, submit: boolean) => {
    const input: ReportInput = {
      version: report?.version ?? null,
      ...(Object.fromEntries(HEAD.map((name) => [name, num(fields[name])])) as Record<(typeof HEAD)[number], number | null>),
      received: num(fields.received) ?? 0,
      remarks: fields.remarks,
      reason: fields.reason,
      custom: fields.custom,
      lines: fields.lines.filter(row => submit || asRequest || (report && report.status !== "draft") || !untouched(row, lastClose)).map(toLine),
    };
    if (hasDuplicateVehicles(input.lines, report?.lines ?? [])) {
      onResult({ error: duplicateVehicleMessage });
      return null;
    }
    if (fields.lines.some(row => row.manualMode && (!row.manualVehicleName.trim() || !hasSerial(row.registration)))) {
      onResult({ error: "Enter a vehicle name and valid registration number for each manual vehicle." });
      return null;
    }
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
  const fromRegister = (row: Row, machine: AssignedMachine): Partial<Row> => fillFromRegister(row, machine, lastClose);
  const pick = (row: Row, id: number) => {
    const machine = machines.find((m) => m.id === id);
    setRow(row.key, machine ? fromRegister(row, machine) : { assetId: null });
  };

  const [ticked, setTicked] = useState<number[]>([]);
  /** Rows whose drilling and breakdown boxes are showing. */
  const [extra, setExtra] = useState<string[]>([]);
  const occupied = new Map<string, Set<string>>();
  for (const row of fields.lines) {
    for (const key of vehicleKeys(toLine(row))) {
      const used = occupied.get(key) ?? new Set<string>();
      used.add(row.key);
      occupied.set(key, used);
    }
  }
  const available = (machine: ReportFormProps["machines"][number], except?: string) =>
    vehicleKeys({ assetId: machine.id, registration: machine.registration }).every(key =>
      [...(occupied.get(key) ?? [])].every(k => k === except));
  const notListed = machines.filter(m => available(m));
  const chosen = notListed.filter((m) => ticked.includes(m.id));
  const addTicked = () => {
    const added = chosen.map((machine) => {
      const row = emptyRow();
      return { ...row, ...fromRegister(row, machine) };
    });
    const proposed = [...fields.lines, ...added];
    if (hasDuplicateVehicles(proposed.map(toLine), report?.lines ?? [])) { onResult({ error: duplicateVehicleMessage }); return; }
    change({ ...fields, lines: proposed });
    setTicked([]);
    if (added.length) openEntry(entryKey(added[0]));
  };

  const lines = fields.lines.map(toLine);
  const duplicate = hasDuplicateVehicles(lines, report?.lines ?? []);
  const coverage = dprCoverage(machines, lines);
  const requiredKeys = new Set(machines.flatMap(machine => {
    const row = assignedEntry(machine, machines, fields.lines);
    return row ? [row.key] : [];
  }));
  const pendingKeys = new Set(coverage.incomplete.flatMap(e => { const row = assignedEntry(e.machine, machines, fields.lines); return row ? [row.key] : []; }));
  const entryStatus = (row: Row) => pendingKeys.has(row.key) ? "Pending" : isNoWork(row.remarks) ? "Idle" : row.breakdown ? "Breakdown" : requiredKeys.has(row.key) ? "Complete" : undefined;
  const needsFullReport = (submit: boolean) => submit || asRequest || (report !== null && report.status !== "draft");
  const markNoWork = (row: Row) => setRow(row.key, { remarks: NO_WORK, ...(row.litres === "" ? { litres: "0" } : {}) });
  const vehicles = fields.lines.filter(row => !row.crusherRole);
  const groups = fields.lines.filter(row => row.crusherRole === "fuel");
  const setGroup = (token: string, part: Partial<Row>) =>
    change({ ...fields, lines: fields.lines.map(row => row.groupToken === token ? { ...row, ...part } : row) });
  const addGroup = () => {
    const groupToken = crypto.randomUUID();
    const added = crusherRoles.map(crusherRole => ({ ...emptyRow(), groupToken, crusherRole }));
    change({ ...fields, lines: [...fields.lines, ...added] });
    openEntry(entryKey(added[0]));
  };
  const convertCrusherGroup = (row: Row, machine: AssignedMachine) => {
    const groupToken = crypto.randomUUID();
    const crusherGroup = machine.label.slice(0, 80);
    const fuel = { ...row, groupToken, crusherGroup, crusherRole: "fuel" as const, startMeter: "", closeMeter: "", run: "", meterUnit: "hours" as const };
    const components = crusherRoles.filter(role => role !== "fuel").map(crusherRole => ({ ...emptyRow(), groupToken, crusherGroup, crusherRole, vehicleCategory: row.vehicleCategory, shift: row.shift }));
    change({ ...fields, lines: fields.lines.flatMap(l => l.key === row.key ? [fuel, ...components] : [l]) });
    openEntry(entryKey(fuel));
  };
  const all = totals(lines);
  const carried = opening ?? 0;
  const start = num(fields.openingLitres) ?? carried;
  const used = num(fields.usedLitres) ?? all.used;
  const worked = closingStock({ opening: start, received: sum([num(fields.received), report?.adjustment ?? 0]), used });
  const left = num(fields.balanceLitres) ?? worked;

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
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const submit = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "submit";
        if (needsFullReport(submit) && coverage.incomplete.length > 0) {
          const first = coverage.incomplete[0];
          const row = assignedEntry(first.machine, machines, fields.lines);
          if (row) openEntry(entryKey(row));
          else {
            const next = withRoster(fields, machines, lastClose);
            change(next);
            const added = assignedEntry(first.machine, machines, next.lines);
            if (added) openEntry(entryKey(added));
          }
          onResult({ error: `${coverage.incomplete.length} assigned vehicles need entries. ${first.machine.label}: ${first.problem}` });
          return;
        }
        // Hidden mobile fields must still participate in native constraint validation.
        // Expand the invalid entry before the browser tries to focus it.
        const invalid = event.currentTarget.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:invalid, select:invalid, textarea:invalid");
        if (invalid) {
          const key = invalid.closest<HTMLElement>("[data-entry-key]")?.dataset.entryKey;
          if (key) flushSync(() => setActiveEntry(key));
          invalid.scrollIntoView({ block: "center" });
          invalid.reportValidity();
          return;
        }
        const badManual = fields.lines.find(row => row.manualMode && (!row.manualVehicleName.trim() || !hasSerial(row.registration)));
        if (badManual) {
          openEntry(entryKey(badManual));
          onResult({ error: "Enter a vehicle name and valid registration number for each manual vehicle." });
          return;
        }
        onResult({});
        startTransition(() => run(submit));
      }}
    >
      {restored && (
        <p className="notice-line" role="status">
          Showing what you had typed and not saved.{" "}
          <button type="button" className="link" onClick={() => { localStorage.removeItem(draftKey); const next = initialFields(); setFields(next); const incomplete = next.lines.find(requiredEntryMissing); setActiveEntry(incomplete ? entryKey(incomplete) : null); setRestored(false); }}>
            Discard it
          </button>
        </p>
      )}

      <div className="vehicle-entry-heading">
        <h2>Vehicle entries</h2>
        <p className="vehicle-entry-totals">{vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"}{groups.length > 0 ? ` · ${groups.length} crusher ${groups.length === 1 ? "group" : "groups"}` : ""} · {all.used} L HSD</p>
      </div>
      {machines.length > 0 && (
        <section className="dpr-progress card" aria-label="Assigned vehicle completion">
          <div><strong>{coverage.accounted} of {coverage.total} assigned vehicles accounted for</strong><span className="hint">{coverage.incomplete.length ? `${coverage.incomplete.length} remaining` : "Ready to submit"}</span></div>
          <progress value={coverage.accounted} max={coverage.total} aria-label="Assigned vehicle completion" />
          <p className="hint">Enter work figures for every vehicle. Use <b>No Work</b> for idle vehicles, or mark Breakdown. Enter Working if work was not measured.</p>
          {coverage.incomplete.some(e => !e.line) && <button type="button" className="button button--quiet" onClick={() => change(withRoster(fields, machines, lastClose))}>Restore missing assigned vehicles</button>}
        </section>
      )}
      {vehicles.length > 0 && (
        <div className="card vehicles" role="region" aria-label="Vehicle entries" tabIndex={0}>
          <div className="vehicles__head" aria-hidden="true">
            {["S.No", "Vehicle", "Vehicle Category", "HSD (L)", "SMR", "CMR", "Hrs / Km", "Trips", "Tonnage", "Shift", "Remarks", "Action"].map((h) => <span key={h}>{h}</span>)}
          </div>
      {vehicles.map((row, index) => {
        const hasVehicle = row.assetId !== null || row.vehicleTypeId !== "" || row.manualMode;
        const legacy = !hasVehicle && row.id !== null && Boolean(row.purpose);
        const savedName = report?.lines.find(l => l.id === row.id)?.vehicle;
        const typeName = vehicleTypes.find(t => String(t.id) === row.vehicleTypeId)?.label;
        const name = row.manualMode ? row.manualVehicleName.trim() || "Manual vehicle" : savedName || typeName || row.purpose || "Saved vehicle";
        const label = machines.find(m => m.id === row.assetId)?.label
          ?? (hasVehicle || legacy ? [name, row.registration].filter(Boolean).join(" — ") : "Select vehicle");
        const key = entryKey(row);
        const expanded = activeEntry === key;
        const mandatory = requiredKeys.has(row.key);
        const rosterMachine = machines.find(m => m.id === row.assetId);
        const previous = lastClose[meterKeyForLine(toLine(row))];
        const meter = meterRun({ startMeter: num(row.startMeter), closeMeter: num(row.closeMeter), run: num(row.run) });
        const needsTyped = row.startMeter === "" || row.closeMeter === "";
        const more = extra.includes(row.key) || Boolean(row.holes || row.breakdown) || lineFields.some((f) => f.required && !f.archived);
        const cell = (label: string, value: string, onChange: (value: string) => void, attributes?: React.InputHTMLAttributes<HTMLInputElement>, field?: string) => (
          <label className={field ? `vehicles__${field}` : undefined}>
            <span className="vehicles__label">{label}</span>
            <input type="number" inputMode="decimal" step="any" min="0" value={value} onChange={(e) => onChange(e.target.value)} {...attributes} />
          </label>
        );
        return (
          <fieldset key={row.key} className="vehicles__row" id={entryId(key)} data-entry-key={key} data-collapsed={!expanded}>
            <legend className="sr-only">Vehicle {index + 1}</legend>
            <EntrySummary label={`${index + 1}. ${label}`} category={row.vehicleCategory} litres={row.litres} status={entryStatus(row)} expanded={expanded} onToggle={() => toggleEntry(key)} />
            <strong className="vehicles__no"><span className="vehicles__no-label">Vehicle </span>{index + 1}</strong>
            <div className="vehicles__vehicle">
              <select
                aria-label="Vehicle"
                required
                disabled={mandatory && row.assetId !== null}
                value={row.assetId !== null ? `a${row.assetId}` : row.manualMode ? "manual" : row.vehicleTypeId ? `t${row.vehicleTypeId}` : legacy ? "legacy" : ""}
                onChange={(e) => {
                  const value = e.target.value;
                  if (value.startsWith("a")) pick(row, Number(value.slice(1)));
                  else if (value === "manual") setRow(row.key, { assetId: null, vehicleTypeId: "", manualMode: true, manualVehicleName: "", purpose: "", registration: "", startMeter: "", closeMeter: "", run: "" });
                }}
              >
                <option value="" disabled>Select vehicle</option>
                {legacy && <option value="legacy">{row.purpose} (existing entry)</option>}
                {row.assetId === null && row.vehicleTypeId && !row.manualMode && <option value={`t${row.vehicleTypeId}`}>{report?.lines.find(l => l.id === row.id)?.vehicle ?? vehicleTypes.find(t => String(t.id) === row.vehicleTypeId)?.label ?? "Saved vehicle type"} (existing entry)</option>}
                {row.assetId !== null && !machines.some(m => m.id === row.assetId) && (
                  <option value={`a${row.assetId}`}>{[report?.lines.find(l => l.id === row.id)?.vehicle ?? "Saved machine", row.registration].filter(Boolean).join(" — ")}</option>
                )}
                {machines.filter(m => m.id === row.assetId || (!(mandatory && row.assetId !== null) && available(m, row.key))).map(m => <option key={m.id} value={`a${m.id}`}>{m.label}</option>)}
                {!(mandatory && row.assetId !== null) && <option value="manual">+ Add Manually</option>}
              </select>
              {row.manualMode && <input aria-label="Vehicle name" placeholder="Vehicle name" maxLength={80} required value={row.manualVehicleName} onChange={e => setRow(row.key, { manualVehicleName: e.target.value })} />}
              {row.assetId === null && (row.manualMode || row.vehicleTypeId !== "") && (
                <input aria-label="Registration" placeholder="Reg. no" maxLength={40} required={row.manualMode} value={row.registration} onChange={(e) => setRow(row.key, { registration: e.target.value })}
                  onBlur={() => { if (previous !== undefined && row.startMeter === "") setRow(row.key, { startMeter: String(previous) }); }} />
              )}
            </div>
            <label className="vehicles__category">
              <span className="vehicles__label">Vehicle Category</span>
              <select required={hasVehicle && !untouched(row, lastClose)} disabled={!hasVehicle} value={hasVehicle ? row.vehicleCategory ?? "" : ""} onChange={(e) => setRow(row.key, { vehicleCategory: e.target.value as Row["vehicleCategory"] })}>
                <option value="" disabled={hasVehicle}>{legacy ? "—" : "Select"}</option>
                <option value="own">Own</option>
                <option value="hire">Hire</option>
              </select>
            </label>
            {cell("HSD (L)", row.litres, (v) => setRow(row.key, { litres: v }), undefined, "hsd")}
            {cell("SMR", row.startMeter, (v) => setRow(row.key, { startMeter: v }), { placeholder: previous === undefined ? undefined : String(previous), title: previous === undefined ? undefined : `Last closing: ${previous}` }, "smr")}
            {cell("CMR", row.closeMeter, (v) => setRow(row.key, { closeMeter: v }), undefined, "cmr")}
            <div className="vehicles__run">
              {needsTyped
                ? cell(row.meterUnit === "km" ? "Km worked" : "Hours worked", row.run, (v) => setRow(row.key, { run: v }))
                : <div className="vehicles__result"><span className="vehicles__label">{row.meterUnit === "km" ? "Km worked" : "Hours worked"}</span><span className="vehicles__worked">{meter.run === null ? "CMR is below SMR" : meter.run}</span></div>}
              <select aria-label="Meter in" value={row.meterUnit} onChange={(e) => setRow(row.key, { meterUnit: e.target.value as Row["meterUnit"] })}>
                <option value="hours">Hrs</option>
                <option value="km">Km</option>
              </select>
            </div>
            {cell("Trips", row.trips, (v) => setRow(row.key, { trips: v }), { step: 1 }, "trips")}
            {cell("Tonnage", row.tonnage, (v) => setRow(row.key, { tonnage: v }), undefined, "tonnage")}
            <label className="vehicles__shift">
              <span className="vehicles__label">Shift</span>
              <select value={row.shift} onChange={(e) => setRow(row.key, { shift: e.target.value as Row["shift"] })}>
                <option value="">—</option>
                <option value="day">Day</option>
                <option value="night">Night</option>
              </select>
            </label>
            {cell("Remarks", row.remarks, (v) => setRow(row.key, { remarks: v }), { ...words, maxLength: 500 }, "remarks")}
            <div className="vehicles__actions">
              <button type="button" className="link" aria-expanded={more} aria-label={`Drilling and breakdown for vehicle ${index + 1}`}
                onClick={() => setExtra(extra.includes(row.key) ? extra.filter((k) => k !== row.key) : [...extra, row.key])}>
                More
              </button>
              {mandatory && <button type="button" className={isNoWork(row.remarks) ? "link dpr-idle-mark" : "link"} aria-label={`Mark vehicle ${index + 1} No Work`} onClick={() => markNoWork(row)}>No Work</button>}
              {!mandatory && <button type="button" className="link link--danger" aria-label={`Remove vehicle ${index + 1}`} onClick={() => removeEntry(key)}>Remove</button>}
            </div>
            {more && (
            <div className="vehicles__more">
              <div className="grid2">
                {input("Holes drilled", row.holes, (v) => setRow(row.key, { holes: v }), { step: 1 })}
                {input("Depth per hole (ft)", row.holeDepthFt, (v) => setRow(row.key, { holeDepthFt: v }))}
                <label className="check">
                  <input type="checkbox" checked={row.breakdown} onChange={(e) => setRow(row.key, { breakdown: e.target.checked })} />
                  Breakdown
                </label>
                {rosterMachine && /crusher/i.test(rosterMachine.type ?? "") && untouched(row, lastClose) && <button type="button" className="button button--quiet" onClick={() => convertCrusherGroup(row, rosterMachine)}>Enter as crusher group</button>}
                <CustomInputs fields={lineFields} values={row.custom} onChange={(custom) => setRow(row.key, { custom })} />
              </div>
            </div>
            )}
          </fieldset>
        );
      })}
        </div>
      )}
      {groups.map((group, index) => (
        <fieldset className="card crusher-group" key={group.groupToken} id={entryId(entryKey(group))} data-entry-key={entryKey(group)} data-collapsed={activeEntry !== entryKey(group)}>
          <legend className="sr-only">Crusher group {index + 1}</legend>
          <EntrySummary label={group.crusherGroup.trim() || `Crusher group ${index + 1}`} category={group.vehicleCategory} litres={group.litres} status={entryStatus(group)} shared expanded={activeEntry === entryKey(group)} onToggle={() => toggleEntry(entryKey(group))} />
          <div className="crusher-group__heading"><h3>Crusher group {index + 1}{group.assetId !== null ? ` · ${machines.find(m => m.id === group.assetId)?.label ?? group.registration}` : ""}</h3>{!requiredKeys.has(group.key) && <button type="button" className="link link--danger" onClick={() => removeEntry(entryKey(group))}>Remove group</button>}</div>
          <div className="crusher-group__fields">
            {input("Crusher group name", group.crusherGroup, v => setGroup(group.groupToken, { crusherGroup: v }), { ...words, maxLength: 80, required: true, placeholder: "e.g. Mobile Crusher (Raja Ghosh)" })}
            {input("Shared HSD (L)", group.litres, v => setRow(group.key, { litres: v }), { required: true })}
            <label>Vehicle Category<select required value={group.vehicleCategory} onChange={e => setGroup(group.groupToken, { vehicleCategory: e.target.value as Row["vehicleCategory"] })}><option value="">Select</option><option value="own">Own</option><option value="hire">Hire</option></select></label>
            <label>Shift<select value={group.shift} onChange={e => setGroup(group.groupToken, { shift: e.target.value as Row["shift"] })}><option value="">—</option><option value="day">Day</option><option value="night">Night</option></select></label>
          </div>
          <p className="hint">HSD is counted once for the group. Use the same group name on later dates to carry forward meter readings.</p>
          <div className="crusher-group__meters">
            {fields.lines.filter(row => row.groupToken === group.groupToken && row.crusherRole !== "fuel").map(row => {
              const previous = lastClose[meterKeyForLine(toLine(row))];
              const meter = meterRun({ startMeter: num(row.startMeter), closeMeter: num(row.closeMeter), run: num(row.run) });
              return <div className="crusher-group__component" key={row.key}>
                <strong>{crusherRoleLabel[row.crusherRole!]}</strong>
                {input("SMR", row.startMeter, v => setRow(row.key, { startMeter: v }), { placeholder: previous === undefined ? undefined : String(previous) })}
                {input("CMR", row.closeMeter, v => setRow(row.key, { closeMeter: v }))}
                {row.startMeter && row.closeMeter ? <div><span className="hint">Hours worked</span><div>{meter.run ?? "Check readings"}</div></div> : input("Hours worked", row.run, v => setRow(row.key, { run: v }))}
                {lineFields.length > 0 && <div className="crusher-group__custom"><CustomInputs fields={lineFields} values={row.custom} onChange={custom => setRow(row.key, { custom })} /></div>}
              </div>;
            })}
          </div>
          <label>Group remarks<textarea rows={2} maxLength={500} value={group.remarks} onChange={e => setRow(group.key, { remarks: e.target.value })} /></label>
          <div className="dpr-group-actions"><button type="button" className="button button--quiet" onClick={() => markNoWork(group)}>No Work</button><label className="check"><input type="checkbox" checked={group.breakdown} onChange={e => setRow(group.key, { breakdown: e.target.checked })} />Breakdown</label></div>
          <CustomInputs fields={lineFields} values={group.custom} onChange={custom => setRow(group.key, { custom })} />
        </fieldset>
      ))}
      {duplicate && <p className="form__error" role="alert">{duplicateVehicleMessage}</p>}
      <div className="crusher-group__buttons">
        <button type="button" className="button button--quiet vehicles__add" onClick={addVehicle}>+ Add vehicle</button>
        <button type="button" className="button button--quiet vehicles__add" onClick={addGroup}>+ Add crusher group</button>
      </div>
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
              Add {chosen.length || ""} {chosen.length === 1 ? "vehicle" : "vehicles"}
            </button>
          </div>
        </details>
      )}

      <h2>Diesel stock</h2>
      <section className="card grid2 report-figures">
        {input("Opening HSD (L)", fields.openingLitres, (v) => set("openingLitres", v), { placeholder: opening === null ? "Required" : String(carried), required: opening === null })}
        {input("Received HSD (L)", fields.received, (v) => set("received", v))}
        {input("Used HSD (L)", fields.usedLitres, (v) => set("usedLitres", v), { placeholder: String(all.used) })}
        {input("Balance HSD (L)", fields.balanceLitres, (v) => set("balanceLitres", v), { placeholder: String(worked) })}
        {input("Price per litre (optional)", fields.pricePerLitre, (v) => set("pricePerLitre", v), {
          "aria-describedby": !report && previousPrice ? "previous-price-hint" : undefined,
        })}
        {!report && previousPrice && (
          <p className="hint" id="previous-price-hint">
            Last saved price for this site: ₹{previousPrice.pricePerLitre} on {previousPrice.date}. Confirm or edit for this report.
          </p>
        )}
        <p className="hint wide">Leave Opening, Used or Balance empty to use the figure shown in grey. Vehicles add up to {all.used} L.</p>
      </section>

      <h2>Day and night totals</h2>
      <section className="card grid2 report-figures">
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
        <div><dt>Opening</dt><dd>{start}</dd></div>
        <div><dt>Received</dt><dd>{num(fields.received) ?? 0}</dd></div>
        <div><dt>Used</dt><dd>{used}</dd></div>
        <div className={left < 0 ? "stock__short" : undefined}><dt>Balance</dt><dd>{left}</dd></div>
      </dl>
      <p className="hint">Lines: {all.trips} trips, {all.tonnage} tonnes.</p>

      {(asRequest || (report && report.status !== "draft")) &&
        input(asRequest ? "Why is this change needed?" : "Why are you changing this report?", fields.reason, (v) => set("reason", v), { ...words, required: true, maxLength: 300 })}

      <div className="report-actions">
        <div className="report-actions__said">
          {result.error && <p className="form__error" role="alert">{result.error}</p>}
          {result.message && <p className="form__done" role="status">{result.message}</p>}
        </div>
        {asRequest ? (
          <button type="submit" className="button" disabled={pending || duplicate}>
            {pending ? "Sending…" : "Send for approval"}
          </button>
        ) : (
          <>
            <button type="submit" className={canSubmit ? "button button--quiet" : "button"} disabled={pending || duplicate}>
              {pending ? "Saving…" : "Save"}
            </button>
            {canSubmit && (
              <button type="submit" value="submit" className="button" disabled={pending || duplicate}>Save and submit</button>
            )}
          </>
        )}
      </div>
    </form>
  );
}
