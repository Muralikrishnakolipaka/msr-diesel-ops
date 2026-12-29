import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import type { OwnershipType } from "../domain/report";
import { round3 } from "../domain/report";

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
    ownershipType: z.enum(["own", "hire"]).nullable().default(null),
  })
  .refine((l) => l.vehicleTypeId !== null || Boolean(l.purpose), "Every line needs a machine, or a purpose if there is none.");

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
  lines: z.array(lineInput).max(200),
});

export type ReportInput = z.input<typeof reportInput>;

/** Historical records and old requests may lack a category, but a new entry must
 * explicitly classify every vehicle. Diesel used for a purpose without a vehicle is exempt. */
export function requireVehicleCategories(lines: readonly { vehicleTypeId: number | null; assetId?: number | null; ownershipType?: OwnershipType | null }[]): void {
  const missing = lines.findIndex((line) =>
    (line.vehicleTypeId !== null || line.assetId != null) && line.ownershipType !== "own" && line.ownershipType !== "hire",
  );
  if (missing !== -1) throw new Refused(`Line ${missing + 1}: Select Own or Hire for Vehicle Category.`);
}
