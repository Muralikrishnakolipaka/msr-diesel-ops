import { z } from "zod";
import { isBusinessDate, MAX_BATCH_ROWS, PAYMENT_STATUSES, SUBCONTRACTS, toPaise } from "../domain/payment";

export const idInput = z.uuid();
const date = z.string().refine(isBusinessDate, "Choose a valid payment date.");
const optionalDate = z.union([z.literal(""), date]).default("");
const amount = z.string().trim().refine(v => v === "" || toPaise(v) !== null, "Enter a valid amount with up to two decimal places.");
const row = z.object({
  id: idInput, version: z.number().int().positive().nullable(), siteId: z.number().int().positive().nullable(),
  subcontract: z.enum(SUBCONTRACTS).nullable().default(null),
  supplier: z.string().trim().max(120), amount, purpose: z.string().trim().max(300), reference: z.string().trim().max(100),
});
export const saveInput = z.object({ batchId: idInput, date, rows: z.array(row).min(1).max(MAX_BATCH_ROWS) })
  .refine(v => new Set(v.rows.map(r => r.id)).size === v.rows.length, "Duplicate payment rows.");
export const rowVersionInput = z.object({ id: idInput, version: z.number().int().positive() });
export const submitInput = z.object({
  rows: z.array(rowVersionInput).min(1).max(MAX_BATCH_ROWS),
  response: z.string().trim().max(1000).default(""),
}).refine(v => new Set(v.rows.map(r => r.id)).size === v.rows.length, "Duplicate payment rows.");
export const decisionInput = rowVersionInput.extend({
  decision: z.enum(["approved", "held", "clarification"]),
  remark: z.string().trim().max(1000),
});
export const filterInput = z.object({
  q: z.string().trim().max(100).default(""),
  site: z.coerce.number().int().min(0).default(0),
  subcontract: z.union([z.literal(""), z.literal("unassigned"), z.enum(SUBCONTRACTS)]).default(""),
  status: z.union([z.literal(""), z.enum(PAYMENT_STATUSES)]).default(""),
  from: optionalDate, to: optionalDate,
  sort: z.enum(["", "date_asc", "date_desc", "supplier_asc", "supplier_desc", "amount_asc", "amount_desc", "site_asc", "site_desc", "status_asc", "status_desc"]).default(""),
  page: z.coerce.number().int().positive().max(100000).default(1),
}).refine(v => !v.from || !v.to || v.from <= v.to, "From date must not be later than To date.");
export type SaveInput = z.input<typeof saveInput>;
export type SubmitInput = z.input<typeof submitInput>;
export type DecisionInput = z.input<typeof decisionInput>;
export type FilterInput = z.input<typeof filterInput>;
