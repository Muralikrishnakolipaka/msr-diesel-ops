import { z } from "zod";
import { COMPANY_NAME } from "./branding";

export const DEFAULTS = { companyName: COMPANY_NAME, lockDays: 3, warningDays: 30, leadDays: 2, unusualPercent: 30, entryFrom: "", entryTo: "" };
export type Settings = typeof DEFAULTS;

const whole = (label: string, min: number, max: number) =>
  z.coerce.number().int(`${label}: use a whole number.`).min(min, `${label}: at least ${min}.`).max(max, `${label}: at most ${max}.`);

const time = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Give the time as hours and minutes.");

export const settingsInput = z.object({
  companyName: z.string().trim().min(1, "Enter the company name.").max(80),
  lockDays: whole("Lock period", 0, 60),
  warningDays: whole("Expiry warning", 1, 180),
  leadDays: whole("Delivery lead time", 0, 30),
  unusualPercent: whole("Unusual-use threshold", 5, 200),
  entryFrom: time.default(""),
  entryTo: time.default(""),
}).refine((s) => (s.entryFrom === "") === (s.entryTo === ""), "Give both entry times, or neither.");
