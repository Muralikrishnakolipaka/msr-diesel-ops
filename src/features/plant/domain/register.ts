/** Reading the existing plant register: finding the columns, understanding the dates, naming what is wrong. */
import { hasSerial, isDate, registrationKey as serialKey } from "@/features/operations/domain/report";
import { DOCUMENT_KEYS, DOCUMENTS, type DocumentKey } from "./expiry";

export type SheetCell = string | number | boolean | Date | null;

const COLUMNS = {
  type: ["machine type", "machine"],
  make: ["make / manufacturer", "make"],
  model: ["model number/ spec/description", "model number", "model"],
  registration: ["s. n/reg. no", "sr. no", "reg. no", "registration"],
  site: ["site"],
  year: ["yom", "year"],
  chassis: ["chasis no", "chassis no", "chassis"],
  engine: ["engine no", "engine"],
  registeredOn: ["rc/invoice date", "rc", "invoice date"],
  fitnessOn: ["fitness"],
  insuranceOn: ["insurance"],
  taxOn: ["tax"],
  permitOn: ["permit"],
  pollutionOn: ["pollution"],
  status: ["operational status working/idle/ breakdown", "operational status working/idle/breakdown", "operational status", "status"],
  reason: ["reason for idle/breakdown", "reason"],
  owner: ["reg owner", "owner"],
  remarks: ["remarks", "pm remarks"],
} as const;
type Column = keyof typeof COLUMNS;

const heading = (cell: SheetCell) => String(cell ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** The header row is the first one naming a machine type and at least one other column we know. */
export function findHeader(rows: readonly (readonly SheetCell[])[]) {
  for (const [index, row] of rows.slice(0, 20).entries()) {
    const cells = row.map(heading);
    const columns = new Map<Column, number>();
    for (const [column, names] of Object.entries(COLUMNS) as [Column, readonly string[]][]) {
      const at = cells.findIndex((cell) => names.includes(cell));
      if (at !== -1) columns.set(column, at);
    }
    if (columns.has("type") && columns.size >= 3) return { index, columns };
  }
  return null;
}

const EMPTY_WORDS = new Set(["", "-", "na", "n/a", "nil"]);

export function readDate(cell: SheetCell): { date: string | null; problem?: string; lifetime?: boolean } {
  if (cell instanceof Date) return { date: cell.toISOString().slice(0, 10) };
  // Excel counts days from 30 December 1899. Anything outside 1990 to 2089 is not a document date.
  if (typeof cell === "number") {
    if (cell < 32874 || cell > 69397) return { date: null, problem: `"${cell}" is not a date` };
    return { date: new Date(Date.UTC(1899, 11, 30) + Math.floor(cell) * 86_400_000).toISOString().slice(0, 10) };
  }
  const text = String(cell ?? "").trim();
  if (EMPTY_WORDS.has(text.toLowerCase())) return { date: null };
  if (text.toLowerCase() === "ltt") return { date: null, lifetime: true };
  const parts = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})$/.exec(text);
  const iso = parts ? `${parts[3]}-${parts[2].padStart(2, "0")}-${parts[1].padStart(2, "0")}` : text;
  return isDate(iso) ? { date: iso } : { date: null, problem: `"${text}" is not a date` };
}

export interface ImportRow {
  /** Row number as the spreadsheet shows it. */
  row: number;
  type: string;
  make: string;
  model: string;
  registration: string | null;
  chassis: string;
  engine: string;
  year: number | null;
  owner: string;
  site: string;
  status: string;
  reason: string;
  remarks: string;
  registeredOn: string | null;
  taxLifetime: boolean;
  dates: Record<DocumentKey, string | null>;
  problems: string[];
}

/** Two entries with the same fingerprint are the same machine entered twice. */
export const fingerprint = (m: Pick<ImportRow, "type" | "make" | "model" | "registration" | "chassis" | "engine" | "year">): string | null => {
  const identifiers = [m.registration ?? "", m.chassis, m.engine];
  if (!identifiers.some(hasSerial)) return null;
  return [m.type, m.make, m.model, m.registration ?? "", m.chassis, m.engine, String(m.year ?? "")].map(serialKey).join("|");
};

export function readRegister(rows: readonly (readonly SheetCell[])[]): ImportRow[] | null {
  const header = findHeader(rows);
  if (!header) return null;

  const found = rows.slice(header.index + 1).flatMap((row, offset): ImportRow[] => {
    const cell = (column: Column) => row[header.columns.get(column) ?? -1] ?? null;
    const word = (column: Column, max = 120) => String(cell(column) ?? "").trim().slice(0, max);
    // Blank and subtotal lines have neither a type nor a serial number.
    if (!word("type") && !word("registration") && !word("make")) return [];

    const problems: string[] = [];
    const dates = {} as Record<DocumentKey, string | null>;
    let taxLifetime = false;
    for (const key of DOCUMENT_KEYS) {
      const read = readDate(cell(key));
      dates[key] = read.date;
      if (key === "taxOn" && read.lifetime) taxLifetime = true;
      if (read.problem) problems.push(`${DOCUMENTS[key]}: ${read.problem}.`);
    }
    const registered = readDate(cell("registeredOn"));
    if (registered.problem) problems.push(`RC/invoice date: ${registered.problem}.`);

    const yearText = word("year");
    const year = /^(19|20)\d{2}$/.test(yearText) ? Number(yearText) : null;
    if (yearText && year === null && !EMPTY_WORDS.has(yearText.toLowerCase())) problems.push(`Year "${yearText}" is not a year.`);
    if (!word("type")) problems.push("No machine type.");
    const registrationText = word("registration", 40);
    const registration = hasSerial(registrationText) ? registrationText : null;

    return [{
      row: header.index + offset + 2,
      type: word("type", 60), make: word("make", 80), model: word("model", 160), registration,
      chassis: word("chassis", 60), engine: word("engine", 60), year, owner: word("owner"), site: word("site", 80),
      status: word("status", 60), reason: word("reason", 300), remarks: word("remarks", 500),
      registeredOn: registered.date, taxLifetime, dates, problems,
    }];
  });

  const serials = new Map<string, number>();
  for (const r of found) {
    if (r.registration) {
      const key = serialKey(r.registration);
      serials.set(key, (serials.get(key) ?? 0) + 1);
    }
  }
  for (const r of found) {
    if (!r.registration) continue;
    const times = serials.get(serialKey(r.registration));
    if (times && times > 1) r.problems.push(`Serial or registration ${r.registration} appears ${times} times.`);
  }
  return found;
}

/** A small CSV reader: quoted fields, doubled quotes, and either kind of line ending. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let field = "";
  let quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (source[i + 1] === '"') field += source[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      rows.at(-1)!.push(field);
      field = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") field += c;
  }
  if (field || rows.at(-1)!.length) rows.at(-1)!.push(field);
  return rows.filter((row) => row.length > 0);
}
