export const figure = (value: number | null) => (value === null ? "Not enough data" : value.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
/** "2026-12-05" reads "5 Dec" on an axis; anything else stays as it is. */
export const axisLabel = (label: string) => (/^\d{4}-\d\d-\d\d$/.test(label) ? DAY.format(new Date(`${label}T00:00:00Z`)) : label);

const FULL_DAY = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
/** A stored date at the start of a cell, as people write it: "2027-01-09 due" reads "09 Jan 2027 due". */
export const readable = (text: string) => text.replace(/^\d{4}-\d\d-\d\d(?!\S)/, (date) => (Number.isNaN(Date.parse(date)) ? date : FULL_DAY.format(new Date(`${date}T00:00:00Z`))));

/** The next round number an axis can end on: 1, 2, 4, 5 or 10 times a power of ten. */
export function roundTop(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((n) => n * power).find((n) => n >= value)!;
}
/** About `count` evenly spaced places along an axis, always with the first. */
export const spread = (length: number, count: number) => {
  const step = Math.max(1, Math.ceil(length / count));
  return Array.from({ length: Math.ceil(length / step) }, (_, i) => i * step);
};
