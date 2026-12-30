/** Payment figures for the analytics page. Money is added in paise, never as a floating number. */
import { isBusinessDate, toPaise, type PaymentStatus } from "./payment";

export interface InsightRow {
  date: string;
  amount: string;
  status: PaymentStatus;
  supplier: string;
  site: string;
  submittedAt: Date | null;
  decidedAt: Date | null;
}

export const PERIOD = 30;
const LONGEST = 92;
export const SPARK = 14;
const ZERO = BigInt(0);
const DAY_MS = 86_400_000;

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const paise = (row: InsightRow) => toPaise(row.amount) ?? ZERO;
const sum = (rows: InsightRow[]) => rows.reduce((total, row) => total + paise(row), ZERO);
const rupee = (value: bigint) => Number(value) / 100;
/** Percentage change, or null when there is nothing earlier to compare with. */
const change = (now: number, before: number) => (before === 0 ? null : Math.round(((now - before) / before) * 1000) / 10);

function ranked(rows: InsightRow[], key: (row: InsightRow) => string) {
  const totals = new Map<string, bigint>();
  for (const row of rows) totals.set(key(row), (totals.get(key(row)) ?? ZERO) + paise(row));
  const all = rupee(sum(rows));
  return [...totals].sort((a, b) => (a[1] === b[1] ? a[0].localeCompare(b[0]) : a[1] > b[1] ? -1 : 1)).slice(0, 5)
    .map(([name, value]) => ({ name, value: rupee(value), share: all ? Math.round((rupee(value) / all) * 100) : 0 }));
}

/** The days the page covers: the dates chosen, or the last 30, and never more than 92. */
export function paymentPeriod(today: string, from?: string, to?: string) {
  const end = to && isBusinessDate(to) ? to : today;
  let start = from && isBusinessDate(from) && from <= end ? from : shift(end, 1 - PERIOD);
  if (start < shift(end, 1 - LONGEST)) start = shift(end, 1 - LONGEST);
  return { from: start, to: end, days: Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS) + 1 };
}

/** `rows` are submitted payments: those dated in the period (or the fortnight ending it), and any still open. */
export function paymentInsights(rows: InsightRow[], today: string, chosen = paymentPeriod(today)) {
  const dates = Array.from({ length: chosen.days }, (_, i) => shift(chosen.from, i));
  const between = (from: number, to: number) => rows.filter((r) => r.date >= shift(chosen.to, from) && r.date <= shift(chosen.to, to));
  const period = between(1 - chosen.days, 0);
  const week = between(-6, 0);
  const priorWeek = between(-13, -7);
  const approved = (list: InsightRow[]) => list.filter((r) => r.status === "approved");
  const share = (list: InsightRow[]) => {
    const total = rupee(sum(list));
    return total ? Math.round((rupee(sum(approved(list))) / total) * 1000) / 10 : null;
  };

  const days = dates.map((date) => {
    const on = period.filter((r) => r.date === date);
    return {
      date,
      count: on.length,
      approved: rupee(sum(approved(on))),
      waiting: rupee(sum(on.filter((r) => r.status === "pending"))),
      returned: rupee(sum(on.filter((r) => r.status === "held" || r.status === "clarification"))),
    };
  });

  const open = rows.filter((r) => r.status !== "approved" && r.status !== "draft");
  const waiting = open.filter((r) => r.status === "pending");
  const age = (r: InsightRow) => Math.max(0, Math.round((Date.parse(today) - Date.parse(r.date)) / DAY_MS));
  const ages = ([["Today or yesterday", 0, 1], ["2 to 3 days", 2, 3], ["4 to 7 days", 4, 7], ["Over a week", 8, Infinity]] as const)
    .map(([name, from, to]) => {
      const list = waiting.filter((r) => age(r) >= from && age(r) <= to);
      return { name, count: list.length, value: rupee(sum(list)) };
    });

  const decided = period.filter((r) => r.submittedAt && r.decidedAt);
  const hours = (list: InsightRow[]) => (list.length
    ? Math.round((list.reduce((t, r) => t + (r.decidedAt!.getTime() - r.submittedAt!.getTime()), 0) / list.length / 3_600_000) * 10) / 10
    : null);

  const weekShare = share(week);
  const priorShare = share(priorWeek);
  return {
    days,
    raised: { value: rupee(sum(period)), count: period.length, change: change(rupee(sum(week)), rupee(sum(priorWeek))), spark: days.slice(-SPARK).map((d) => d.approved + d.waiting + d.returned) },
    approved: {
      percent: share(period),
      points: weekShare === null || priorShare === null ? null : Math.round((weekShare - priorShare) * 10) / 10,
      value: rupee(sum(approved(period))),
      spark: days.slice(-SPARK).map((d) => d.approved),
    },
    waiting: { value: rupee(sum(waiting)), count: waiting.length, oldest: waiting.length ? Math.max(...waiting.map(age)) : null, spark: days.slice(-SPARK).map((d) => d.waiting) },
    decision: { hours: hours(decided), count: decided.length, returned: open.length - waiting.length, spark: days.slice(-SPARK).map((d) => decided.filter((r) => r.date === d.date).length) },
    suppliers: ranked(period, (r) => r.supplier),
    sites: ranked(period, (r) => r.site),
    ages,
  };
}
export type PaymentInsights = ReturnType<typeof paymentInsights>;
