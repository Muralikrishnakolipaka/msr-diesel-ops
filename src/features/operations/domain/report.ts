/** The daily report's own rules: meters, totals, stock chain, lock period and what changed. */
import { closingStock } from "./stock";

export const LOCK_DAYS = 3;
export type MeterUnit = "hours" | "km";
export type VehicleCategory = "own" | "hire";
export const vehicleCategoryLabel = (value: VehicleCategory | null | undefined) => value === "own" ? "Own" : value === "hire" ? "Hire" : "";
export const crusherRoles = ["fuel", "jaw", "cone", "screen"] as const;
export type CrusherRole = typeof crusherRoles[number];
export const crusherRoleLabel = { fuel: "Shared HSD", jaw: "Jaw Crusher", cone: "Cone Crusher", screen: "Screen" } as const;
export type VehicleIdentity = { id: number | null; assetId?: number | null; registration: string; manualVehicleName?: string | null; crusherGroup?: string | null; crusherRole?: CrusherRole | null };
export const crusherNameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");
export const specialVehicleName = (line: Pick<VehicleIdentity, "manualVehicleName" | "crusherGroup" | "crusherRole">) =>
  line.crusherGroup && line.crusherRole ? (line.crusherRole === "fuel" ? line.crusherGroup : `${line.crusherGroup} — ${crusherRoleLabel[line.crusherRole]}`) : line.manualVehicleName || undefined;
export const duplicateVehicleMessage = "This vehicle has already been entered for the selected site and date.";
export type ReportStatus = "draft" | "submitted" | "verified";

export interface Line {
  id: number | null;
  /** The register entry, when the machine was picked from it. */
  assetId?: number | null;
  custom?: Record<string, string>;
  vehicleTypeId: number | null;
  purpose: string | null;
  manualVehicleName?: string | null;
  crusherGroup?: string | null;
  crusherRole?: CrusherRole | null;
  registration: string;
  litres: number;
  startMeter: number | null;
  closeMeter: number | null;
  /** Typed hours or km, used only when a reading is missing. */
  run: number | null;
  meterUnit: MeterUnit;
  holes: number | null;
  holeDepthFt: number | null;
  trips: number | null;
  tonnage: number | null;
  breakdown: boolean;
  remarks: string;
  shift?: "day" | "night" | null;
  vehicleCategory?: VehicleCategory | null;
}

// Three decimal places, added as whole numbers so totals never drift.
export const round3 = (value: number) => Math.round(value * 1000) / 1000;
export const sum = (values: (number | null)[]) => values.reduce<number>((total, v) => total + Math.round((v ?? 0) * 1000), 0) / 1000;

export const registrationKey = (registration: string) => registration.toUpperCase().replace(/[^A-Z0-9]/g, "");

// The register writes these where a machine has no serial number.
const NOT_SERIALS = new Set(["", "NEW", "NA", "NIL", "OLD"]);
export const hasSerial = (registration: string) => !NOT_SERIALS.has(registrationKey(registration));

/** What ties a machine's readings from day to day: its registration, or its place in the register without one. */
export const meterKeyFor = (registration: string, assetId?: number | null) =>
  hasSerial(registration) ? registrationKey(registration) : assetId ? `#${assetId}` : "";

export const meterKeyForLine = (line: Omit<VehicleIdentity, "id">) =>
  line.crusherRole ? (line.crusherRole === "fuel" || !line.crusherGroup ? "" : `crusher:${crusherNameKey(line.crusherGroup)}:${line.crusherRole}`) : meterKeyFor(line.registration, line.assetId);

export function vehicleKeys(line: Omit<VehicleIdentity, "id">): string[] {
  if (line.crusherRole && line.crusherGroup) return [`crusher:${crusherNameKey(line.crusherGroup)}:${line.crusherRole}`, ...(line.crusherRole === "fuel" && line.assetId != null ? [`asset:${line.assetId}`, ...(hasSerial(line.registration) ? [`reg:${registrationKey(line.registration)}`] : [])] : [])];
  return [...(line.assetId != null ? [`asset:${line.assetId}`] : []), ...(hasSerial(line.registration) ? [`reg:${registrationKey(line.registration)}`] : [])];
}

/** Existing historical duplicates may remain unchanged, but no additional duplicate may be introduced. */
export function hasDuplicateVehicles(lines: readonly VehicleIdentity[], existing: readonly VehicleIdentity[] = []) {
  const ids = new Set<number>();
  const seen = new Map<string, VehicleIdentity[]>();
  const old = new Map(existing.filter(l => l.id !== null).map(l => [l.id, new Set(vehicleKeys(l))]));
  for (const line of lines) {
    if (line.id !== null) {
      if (ids.has(line.id)) return true;
      ids.add(line.id);
    }
    for (const key of vehicleKeys(line)) {
      const prior = seen.get(key) ?? [];
      if (prior.some(other => line.id === null || other.id === null || !old.get(line.id)?.has(key) || !old.get(other.id)?.has(key))) return true;
      seen.set(key, [...prior, line]);
    }
  }
  return false;
}

export function meterRun(line: Pick<Line, "startMeter" | "closeMeter" | "run">): { run: number | null; typed: boolean } {
  if (line.startMeter !== null && line.closeMeter !== null) {
    const run = round3(line.closeMeter - line.startMeter);
    return { run: run < 0 ? null : run, typed: false };
  }
  return { run: line.run, typed: line.run !== null };
}

export const drilledFeet = (line: Pick<Line, "holes" | "holeDepthFt">) =>
  line.holes !== null && line.holeDepthFt !== null ? round3(line.holes * line.holeDepthFt) : null;

export interface Totals {
  used: number;
  trips: number;
  tonnage: number;
}

export const totals = (lines: readonly Line[]): Totals => ({
  used: sum(lines.map((l) => l.litres)),
  trips: sum(lines.map((l) => l.trips)),
  tonnage: sum(lines.map((l) => l.tonnage)),
});

export interface ShiftTotals {
  tripsDay: number | null;
  tripsNight: number | null;
  tonnageDay: number | null;
  tonnageNight: number | null;
}

/** Things the office should look at. They never block saving. */
export function flags(lines: readonly Line[], shifts: ShiftTotals, lastClose: ReadonlyMap<string, number>): string[] {
  const found: string[] = [];
  const last = new Map(lastClose);
  lines.forEach((line, index) => {
    const name = `Line ${index + 1}${line.registration ? ` (${line.registration})` : ""}`;
    const key = meterKeyForLine(line);
    const previous = key ? last.get(key) : undefined;
    if (line.startMeter !== null && line.closeMeter !== null && line.closeMeter < line.startMeter) {
      found.push(`${name}: closing reading is below the start.`);
    }
    if (previous !== undefined && line.startMeter !== null && line.startMeter !== previous) {
      found.push(`${name}: start ${line.startMeter} differs from the last closing ${previous}.`);
    }
    if (meterRun(line).typed) found.push(`${name}: ${line.meterUnit} were typed, a reading is missing.`);
    if (key && line.closeMeter !== null) last.set(key, line.closeMeter);
  });

  const all = totals(lines);
  if (shifts.tripsDay !== null || shifts.tripsNight !== null) {
    const stated = sum([shifts.tripsDay, shifts.tripsNight]);
    if (stated !== all.trips) found.push(`Day and night trips add to ${stated}; the lines add to ${all.trips}.`);
  }
  if (shifts.tonnageDay !== null || shifts.tonnageNight !== null) {
    const stated = sum([shifts.tonnageDay, shifts.tonnageNight]);
    if (stated !== all.tonnage) found.push(`Day and night tonnage adds to ${stated}; the lines add to ${all.tonnage}.`);
  }
  return found;
}

export interface DayMovement {
  date: string;
  received: number;
  used: number;
  adjustment: number;
  /** Figures typed by hand. Each replaces the calculated one and is carried forward. */
  openingTyped?: number | null;
  usedTyped?: number | null;
  closingTyped?: number | null;
}
export type ChainedDay = DayMovement & { opening: number; closing: number };

/** Carries stock from day to day. `days` must be in date order. */
export function chainStock(opening: number, days: readonly DayMovement[]): ChainedDay[] {
  let carried = opening;
  return days.map((day) => {
    const start = day.openingTyped ?? carried;
    const used = day.usedTyped ?? day.used;
    const closing = day.closingTyped ?? closingStock({ opening: start, received: sum([day.received, day.adjustment]), used });
    const chained = { ...day, opening: start, used, closing };
    carried = closing;
    return chained;
  });
}

export interface TypedStock {
  openingTyped: number | null;
  usedTyped: number | null;
  balanceTyped: number | null;
  opening: number;
  received: number;
  adjustment: number;
  used: number;
}

/** Where a typed stock figure disagrees with what the app would have worked out. */
export function stockFlags(day: TypedStock, carried: number | null, lineTotal: number): string[] {
  const found: string[] = [];
  if (day.openingTyped !== null && carried !== null && day.openingTyped !== carried) {
    found.push(`Opening ${day.openingTyped} L was typed; the day before closed at ${carried} L.`);
  }
  if (day.usedTyped !== null && day.usedTyped !== lineTotal) {
    found.push(`Used ${day.usedTyped} L was typed; the vehicles add up to ${lineTotal} L.`);
  }
  const worked = closingStock({ opening: day.opening, received: sum([day.received, day.adjustment]), used: day.used });
  if (day.balanceTyped !== null && day.balanceTyped !== worked) {
    found.push(`Balance ${day.balanceTyped} L was typed; the figures give ${worked} L.`);
  }
  return found;
}

/** Today's date at the sites, as YYYY-MM-DD. */
export const today = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);

export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export const isLocked = (date: string, now: string, lockDays = LOCK_DAYS) => date < addDays(now, -lockDays);

/** A report flattened to label and value, so two versions can be compared and shown to a person. */
export type Snapshot = Record<string, string | number>;

export function changes(before: Snapshot, after: Snapshot): { label: string; from: string; to: string }[] {
  const labels = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return labels
    .filter((label) => before[label] !== after[label])
    .map((label) => ({ label, from: String(before[label] ?? "—"), to: String(after[label] ?? "—") }));
}
