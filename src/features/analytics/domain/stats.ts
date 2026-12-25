/** Simple statistics behind the KPIs and forecasts (PRD 5.8). Null always means "not enough data". */
import { daysOfCover } from "@/features/operations/domain/stock";
import { addDays, round3, sum } from "@/features/operations/domain/report";

export const LEAD_DAYS = 2;
export const UNUSUAL_OVER = 0.3;

export interface UseDay {
  date: string;
  used: number;
}

export const average = (values: number[]) => (values.length ? sum(values) / values.length : null);

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export const ratio = (part: number, whole: number) => (whole > 0 ? round3(part / whole) : null);

/** Average use over the last 14 reported days; needs all 14. */
export function dailyUse(days: readonly UseDay[]): number | null {
  if (days.length < 14) return null;
  return round3(average(days.slice(-14).map((d) => d.used))!);
}

export function runOut(left: number, days: readonly UseDay[], today: string, leadDays = LEAD_DAYS) {
  const use = dailyUse(days);
  const cover = use === null ? null : daysOfCover(left, use);
  if (cover === null) return null;
  const date = addDays(today, cover);
  const orderBy = addDays(date, -leadDays);
  return { cover, date, orderBy: orderBy < today ? today : orderBy };
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** One future day: the mean and variance of the same weekday over the last 8 weeks, else of the last 14 reports. */
function expect(days: readonly UseDay[], date: string) {
  const since = addDays(date, -56);
  const same = days.filter((d) => d.date >= since && d.date < date && weekday(d.date) === weekday(date)).map((d) => d.used);
  const values = same.length ? same : days.slice(-14).map((d) => d.used);
  const mean = average(values) ?? 0;
  return { mean, variance: average(values.map((v) => (v - mean) ** 2)) ?? 0 };
}

/** Diesel needed for the `count` days from `start`, with a range of one standard deviation. */
export function forecast(days: readonly UseDay[], start: string, count: number) {
  const each = Array.from({ length: Math.max(count, 0) }, (_, i) => expect(days, addDays(start, i)));
  const litres = sum(each.map((e) => e.mean));
  const spread = Math.sqrt(each.reduce((total, e) => total + e.variance, 0));
  return { litres: Math.round(litres), low: Math.max(0, Math.round(litres - spread)), high: Math.round(litres + spread) };
}

export const need = (days: readonly UseDay[], today: string, count: number) =>
  days.length < 28 ? null : forecast(days, addDays(today, 1), count);

/** Used so far this month plus the forecast for the days after today. */
export function monthEnd(days: readonly UseDay[], today: string) {
  if (days.length < 14) return null;
  const month = today.slice(0, 7);
  const soFar = sum(days.filter((d) => d.date.startsWith(month)).map((d) => d.used));
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const reportedToday = days.some((d) => d.date === today);
  const start = reportedToday ? addDays(today, 1) : today;
  const rest = forecast(days, start, last - Number(start.slice(8)) + 1);
  return Math.round(soFar + (start.startsWith(month) ? rest.litres : 0));
}

/** How far off next-day forecasts were over the last 30 reported days, as a percentage. */
export function forecastError(days: readonly UseDay[]): number | null {
  let off = 0;
  let actual = 0;
  for (let i = Math.max(28, days.length - 30); i < days.length; i++) {
    off += Math.abs(forecast(days.slice(0, i), days[i].date, 1).litres - days[i].used);
    actual += days[i].used;
  }
  return actual > 0 ? Math.round((off / actual) * 100) : null;
}

/** The latest reported day, when it is well above the median of the 30 before it. */
export function unusualDay(days: readonly UseDay[], over = UNUSUAL_OVER) {
  if (days.length < 14) return null;
  const latest = days[days.length - 1];
  const usual = median(days.slice(-31, -1).map((d) => d.used));
  return usual && latest.used > usual * (1 + over) ? { ...latest, usual } : null;
}

export interface Reading {
  date: string;
  rate: number;
}

/** A machine's latest litres per hour or km, when well above its own recent median. Needs 10 readings. */
export function unusualRate(readings: readonly Reading[], over = UNUSUAL_OVER) {
  if (readings.length < 10) return null;
  const latest = readings[readings.length - 1];
  const since = addDays(latest.date, -30);
  const usual = median(readings.slice(0, -1).filter((r) => r.date >= since).map((r) => r.rate));
  return usual && latest.rate > usual * (1 + over) ? { ...latest, usual } : null;
}

/** The same length of time immediately before. */
export function previousRange(from: string, to: string) {
  const length = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return { from: addDays(from, -length), to: addDays(from, -1) };
}

export const change = (now: number | null, before: number | null) =>
  now === null || before === null || before === 0 ? null : Math.round(((now - before) / before) * 100);
