import { lastDays } from "@/features/analytics/application/data";
import { listSites } from "@/features/sites/application/sites";
import type { AccessScope } from "@/features/identity/domain/access";
import { today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";

export type Query = Record<string, string | string[] | undefined>;
export const one = (query: Query, name: string) => (typeof query[name] === "string" && query[name] ? (query[name] as string) : undefined);

export const PERIODS = { today: "Today", week: "Last 7 days", month: "Last 30 days", quarter: "Last 90 days", thismonth: "This month", custom: "Choose dates" } as const;
export type Period = keyof typeof PERIODS;

function rangeOf(period: Period, from?: string, to?: string) {
  const now = today();
  if (period === "today") return { from: now, to: now };
  if (period === "week") return lastDays(7);
  if (period === "quarter") return lastDays(90);
  if (period === "thismonth") return { from: `${now.slice(0, 7)}-01`, to: now };
  const month = lastDays(30);
  return period === "custom" ? { from: from ?? month.from, to: to ?? month.to } : month;
}

/** The dates and site chosen in the address bar, defaulting to the last 30 days of everything. */
export async function filters(scope: AccessScope, query: Query) {
  const sites = await listSites(db(), scope);
  const site = Number(one(query, "site"));
  const asked = one(query, "period");
  const [from, to] = [one(query, "from"), one(query, "to")];
  // A link that only names dates still works.
  const period: Period = asked && Object.hasOwn(PERIODS, asked) ? (asked as Period) : from || to ? "custom" : "month";
  const siteId = Number.isInteger(site) && site > 0 ? site : undefined;
  const { from: start, to: end } = rangeOf(period, from, to);
  return { sites, period, range: { from: start, to: end, siteId } };
}
export type Chosen = Awaited<ReturnType<typeof filters>>;

/** The same choices, for a link to another analytics page. */
export function keep({ period, range }: Pick<Chosen, "period" | "range">, more: Record<string, string> = {}) {
  const query = new URLSearchParams(more);
  if (range.siteId) query.set("site", String(range.siteId));
  if (period !== "month") query.set("period", period);
  if (period === "custom") {
    query.set("from", range.from);
    query.set("to", range.to);
  }
  return query.size ? `?${query}` : "";
}
