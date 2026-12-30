import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { round3, crusherRoles, crusherNameKey, hasSerial, hasDuplicateVehicles, duplicateVehicleMessage, type VehicleIdentity, type VehicleCategory } from "../domain/report";

const amount = z.number().finite().min(0, "Numbers cannot be negative.").max(1_000_000_000).transform(round3);
const count = z.number().int("Trips and holes are whole numbers.").min(0).max(1_000_000);
const text = (max: number) => z.string().trim().max(max);

const lineInput = z
  .object({
    id: z.number().int().nullable(),
    assetId: z.number().int().nullable().default(null),
    custom: z.record(z.string(), z.string().max(300)).default({}),
    vehicleTypeId: z.number().int().nullable(),
    purpose: text(80).nullable(),
    registration: text(40),
    manualVehicleName: text(80).nullable().default(null),
    crusherGroup: text(80).nullable().default(null),
    crusherRole: z.enum(crusherRoles).nullable().default(null),
    litres: amount,
    startMeter: amount.nullable(),
    closeMeter: amount.nullable(),
    run: amount.nullable(),
    meterUnit: z.enum(["hours", "km"]),
    holes: count.nullable(),
    holeDepthFt: amount.nullable(),
    trips: count.nullable(),
    tonnage: amount.nullable(),
    breakdown: z.boolean(),
    remarks: text(500),
    shift: z.enum(["day", "night"]).nullable().default(null),
    vehicleCategory: z.enum(["own", "hire"]).nullable().default(null),
  })
  .refine((l) => l.vehicleTypeId !== null || l.assetId !== null || Boolean(l.purpose || l.manualVehicleName || l.crusherRole), "Select a vehicle.");

export const reportInput = z.object({
  /** The version the form was opened with; null for a report that does not exist yet. */
  version: z.number().int().nullable(),
  openingLitres: amount.nullable(),
  /** Typed over the calculated figures; null leaves them calculated. */
  usedLitres: amount.nullable().default(null),
  balanceLitres: amount.nullable().default(null),
  received: amount,
  pricePerLitre: amount.nullable(),
  tripsDay: count.nullable(),
  tripsNight: count.nullable(),
  tonnageDay: amount.nullable(),
  tonnageNight: amount.nullable(),
  remarks: text(2000),
  custom: z.record(z.string(), z.string().max(300)).default({}),
  reason: text(300),
  lines: z.array(lineInput).max(2000),
});

export type ReportInput = z.input<typeof reportInput>;

type VehicleSelection = VehicleIdentity & { vehicleTypeId: number | null; assetId?: number | null; purpose: string | null; vehicleCategory?: VehicleCategory | null };
const hasVehicle = (line: VehicleSelection) => line.vehicleTypeId !== null || line.assetId != null || Boolean(line.manualVehicleName || line.crusherRole);

/** Allow only already-stored purpose-only lines, never new ones. Every vehicle needs its daily category. */
export function requireVehicleEntries(lines: readonly VehicleSelection[], existing: readonly VehicleSelection[] = []): void {
  for (const [index, line] of lines.entries()) {
    if (hasVehicle(line)) {
      const old = existing.find(l => l.id === line.id && l.id !== null);
      if (line.manualVehicleName && (line.assetId != null || !hasSerial(line.registration))) throw new Refused(`Line ${index + 1}: Enter a valid registration number for the manual vehicle.`);
      if (line.assetId == null && !line.crusherRole && !hasSerial(line.registration) && !(old && old.vehicleTypeId === line.vehicleTypeId && old.registration === line.registration && !line.manualVehicleName)) {
        throw new Refused(`Line ${index + 1}: Enter a valid registration number for the manual vehicle.`);
      }
      if (line.vehicleCategory !== "own" && line.vehicleCategory !== "hire") {
        throw new Refused(`Line ${index + 1}: Select Own or Hire for Vehicle Category.`);
      }
      continue;
    }
    const legacy = line.id !== null && existing.some((old) => old.id === line.id && !hasVehicle(old) && Boolean(old.purpose) && old.purpose === line.purpose);
    if (!legacy) throw new Refused(`Line ${index + 1}: Select a vehicle.`);
  }
}


/** Validate the complete proposed report, while the site is locked. Components never carry fuel. */
export function validateVehicleRows(lines: readonly z.output<typeof lineInput>[], existing: readonly VehicleIdentity[] = []) {
  if (hasDuplicateVehicles(lines, existing)) throw new Refused(duplicateVehicleMessage);
  const groups = new Map<string, typeof lines[number][]>();
  for (const line of lines) {
    if (!line.crusherRole && !line.crusherGroup) continue;
    const linkedFuel = line.crusherRole === "fuel" && line.assetId !== null;
    if (!line.crusherRole || !line.crusherGroup?.trim() || (!linkedFuel && (line.assetId !== null || line.vehicleTypeId !== null || line.registration)) || line.manualVehicleName || line.purpose) {
      throw new Refused("Enter a crusher group name; its components do not need registration numbers.");
    }
    if (line.meterUnit !== "hours" || (line.crusherRole === "fuel" ? [line.startMeter, line.closeMeter, line.run].some(v => v !== null) : line.litres !== 0)) {
      throw new Refused("Enter HSD once for the crusher group and meter readings separately for its components.");
    }
    const key = crusherNameKey(line.crusherGroup);
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  for (const rows of groups.values()) {
    const fuel = rows.find(l => l.crusherRole === "fuel");
    if (rows.length !== 4 || !fuel || !crusherRoles.every(role => rows.some(l => l.crusherRole === role))) throw new Refused("Each crusher group needs shared HSD, Jaw Crusher, Cone Crusher and Screen.");
    if (!fuel.vehicleCategory || rows.some(l => l.vehicleCategory !== fuel.vehicleCategory || l.shift !== fuel.shift || l.crusherGroup !== fuel.crusherGroup)) throw new Refused("Use the same group name, category and shift for the crusher group and its components.");
  }
}
