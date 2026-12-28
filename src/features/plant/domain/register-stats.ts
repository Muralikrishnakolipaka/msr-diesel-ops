/** Figures about the machine register. Pure: the caller passes machines already scoped to the reader. */
import { DOCUMENT_KEYS, DOCUMENTS, type DocumentKey } from "./expiry";

/** What the figures need to know about a machine. */
export interface RegisterAsset extends Record<DocumentKey, string | null> {
  id: number;
  site: string;
  siteId: number | null;
  type: string;
  make: string;
  model: string;
  owner: string;
  status: string;
  year: number | null;
  registration: string;
  chassis: string;
  engine: string;
  taxLifetime: boolean;
}

export interface RegisterFilter {
  site?: string;
  type?: string;
  make?: string;
  owner?: string;
  status?: string;
  age?: string;
  year?: string;
  /** "expired", "due", "missing" or "ok". */
  papers?: string;
}

export const NONE = "Not recorded";
export const AGE_BANDS = ["0–3 years", "4–7 years", "8–12 years", "13 years or more", NONE] as const;

export const label = (value: string | null | undefined) => value?.trim() || NONE;
/** Makes are typed by hand, so "TATA" and "Tata " are one make. */
export const makeLabel = (value: string) => label(value).replace(/\s+/g, " ").toUpperCase().replace(NONE.toUpperCase(), NONE);

export function ageBand(year: number | null, thisYear: number): (typeof AGE_BANDS)[number] {
  if (!year) return NONE;
  const age = thisYear - year;
  return AGE_BANDS[age <= 3 ? 0 : age <= 7 ? 1 : age <= 12 ? 2 : 3];
}

export type PaperState = "ok" | "due" | "expired" | "missing";

export function paperState(asset: RegisterAsset, key: (typeof DOCUMENT_KEYS)[number], today: string, warnBy: string): PaperState {
  if (key === "taxOn" && asset.taxLifetime) return "ok";
  const date = asset[key];
  if (!date) return "missing";
  return date < today ? "expired" : date <= warnBy ? "due" : "ok";
}

/** The most urgent state among a machine's documents; "missing" only when nothing at all is recorded. */
export function papersOf(asset: RegisterAsset, today: string, warnBy: string): PaperState {
  const states = DOCUMENT_KEYS.map((key) => paperState(asset, key, today, warnBy));
  if (states.includes("expired")) return "expired";
  if (states.includes("due")) return "due";
  return states.every((s) => s === "missing") ? "missing" : "ok";
}

export function matching<T extends RegisterAsset>(assets: readonly T[], filter: RegisterFilter, today: string, warnBy: string) {
  const thisYear = Number(today.slice(0, 4));
  const is = (wanted: string | undefined, actual: string) => !wanted || wanted === actual;
  return assets.filter(
    (a) =>
      is(filter.site, label(a.site)) && is(filter.type, label(a.type)) && is(filter.make, makeLabel(a.make)) &&
      is(filter.owner, label(a.owner)) && is(filter.status, label(a.status)) && is(filter.age, ageBand(a.year, thisYear)) &&
      is(filter.year, label(a.year?.toString())) && is(filter.papers, papersOf(a, today, warnBy)),
  );
}

export interface Share {
  label: string;
  value: number;
}

/** Machines per value, largest first; "Not recorded" always last. */
export function countBy(assets: readonly RegisterAsset[], key: (a: RegisterAsset) => string): Share[] {
  const counts = new Map<string, number>();
  for (const asset of assets) counts.set(key(asset), (counts.get(key(asset)) ?? 0) + 1);
  return [...counts]
    .map(([name, value]) => ({ label: name, value }))
    .sort((a, b) => Number(a.label === NONE) - Number(b.label === NONE) || b.value - a.value || a.label.localeCompare(b.label));
}

const FIELDS: [string, (a: RegisterAsset) => unknown][] = [
  ["Registration number", (a) => a.registration], ["Chassis number", (a) => a.chassis], ["Engine number", (a) => a.engine],
  ["Make", (a) => a.make], ["Model", (a) => a.model], ["Year", (a) => a.year], ["Owner", (a) => a.owner],
  ["Site", (a) => a.siteId], ["Insurance date", (a) => a.insuranceOn],
];

export function registerStats(assets: readonly RegisterAsset[], today: string, warnBy: string) {
  const thisYear = Number(today.slice(0, 4));
  const ages = assets.flatMap((a) => (a.year ? [thisYear - a.year] : []));
  const papers = assets.map((a) => papersOf(a, today, warnBy));
  const distinct = (key: (a: RegisterAsset) => string) => new Set(assets.map(key).filter((v) => v !== NONE)).size;
  const bands = countBy(assets, (a) => ageBand(a.year, thisYear));
  return {
    machines: assets.length,
    sites: distinct((a) => label(a.site)),
    types: distinct((a) => label(a.type)),
    makes: distinct((a) => makeLabel(a.make)),
    averageAge: ages.length ? Math.round((ages.reduce((s, v) => s + v, 0) / ages.length) * 10) / 10 : null,
    expired: papers.filter((p) => p === "expired").length,
    due: papers.filter((p) => p === "due").length,
    unnumbered: assets.filter((a) => !a.registration && !a.chassis).length,
    bySite: countBy(assets, (a) => label(a.site)),
    byType: countBy(assets, (a) => label(a.type)),
    byMake: countBy(assets, (a) => makeLabel(a.make)),
    byOwner: countBy(assets, (a) => label(a.owner)),
    byStatus: countBy(assets, (a) => label(a.status)),
    byYear: countBy(assets, (a) => label(a.year?.toString())).filter((s) => s.label !== NONE).sort((a, b) => a.label.localeCompare(b.label)),
    byAge: AGE_BANDS.map((name) => ({ label: name, value: bands.find((b) => b.label === name)?.value ?? 0 })),
    documents: DOCUMENT_KEYS.map((key) => {
      const states = assets.map((a) => paperState(a, key, today, warnBy));
      const count = (s: PaperState) => states.filter((v) => v === s).length;
      return { label: DOCUMENTS[key], ok: count("ok"), due: count("due"), expired: count("expired"), missing: count("missing") };
    }),
    completeness: FIELDS.map(([name, value]) => ({ label: name, value: assets.filter((a) => Boolean(value(a))).length })),
  };
}
