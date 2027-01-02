export const PAYMENT_STATUSES = ["draft", "pending", "approved", "held", "clarification"] as const;
export type PaymentStatus = typeof PAYMENT_STATUSES[number];
export type Decision = "approved" | "held" | "clarification";
export const STATUS_LABEL: Record<PaymentStatus, string> = {
  draft: "Draft", pending: "Pending approval", approved: "Approved", held: "Hold", clarification: "Clarification",
};
export const MAX_INVOICE_BYTES = 5 * 1024 * 1024;
export const MAX_BATCH_ROWS = 100;

/** Accept plain decimal rupees or correctly grouped Indian/international commas. Never round. */
export function toPaise(value: string): bigint | null {
  const match = /^(\d+|[1-9]\d{0,2}(?:,\d{3})+|[1-9]\d?(?:,\d{2})*,\d{3})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const whole = match[1].replace(/,/g, "");
  if (whole.length > 12) return null;
  const fraction = match[2] ?? "";
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}
export function rupees(paise: bigint): string {
  return `${paise / BigInt(100)}.${String(paise % BigInt(100)).padStart(2, "0")}`;
}
export function money(value: string | null): string {
  if (value === null) return "₹0.00";
  const [whole, fraction = ""] = value.split(".");
  if (!/^\d+$/.test(whole)) return "₹0.00";
  return `₹${new Intl.NumberFormat("en-IN").format(BigInt(whole))}.${fraction.padEnd(2, "0")}`;
}
export function totalAmounts(values: readonly string[]): string {
  return rupees(values.reduce((sum, value) => sum + (toPaise(value) ?? BigInt(0)), BigInt(0)));
}
export function editable(status: PaymentStatus): boolean {
  return status === "draft" || status === "clarification";
}
export function decidable(status: PaymentStatus): boolean {
  return status === "pending" || status === "held";
}
/** An approval given by mistake can be withdrawn, to Hold or Clarification. */
export function reopenable(status: PaymentStatus): boolean {
  return status === "approved";
}
export function decisionError(status: PaymentStatus, decision: Decision, remark: string): string | null {
  if (status === "approved" && decision === "approved") return "This payment is already approved.";
  if (!decidable(status) && !reopenable(status)) return "Only pending, held or approved payments can be decided.";
  if (decision !== "approved" && !remark.trim()) return "Enter Director remarks for Hold or Clarification.";
  return null;
}
// Stable MySQL enum values, including the legacy spellings. MSR denotes a direct owner payment.
export const SUBCONTRACTS = ["SMR", "Rockteck", "Balaji", "MSR"] as const;
export type Subcontract = typeof SUBCONTRACTS[number];

/** Display labels only: never rewrite historical payment values or treat unknown (null) as direct. */
export function subcontractLabel(value: string | null | undefined, missing = "—"): string {
  if (value === "MSR") return "N/A";
  if (value === "Rockteck") return "Rocktec";
  return value || missing;
}
export function submissionError(row: { supplier: string; amount: string | null; siteId: number | null; subcontract: Subcontract | null; purpose: string }): string | null {
  if (!row.supplier.trim()) return "Enter the supplier.";
  if (!row.amount || (toPaise(row.amount) ?? BigInt(0)) <= BigInt(0)) return "Enter an amount greater than zero (up to two decimal places).";
  if (!row.siteId) return "Select a site.";
  if (!row.subcontract || !SUBCONTRACTS.includes(row.subcontract)) return "Select a subcontract.";
  if (!row.purpose.trim()) return "Enter the purpose.";
  return null;
}
export function isBusinessDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
export function indianToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
