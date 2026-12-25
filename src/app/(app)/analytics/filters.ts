import { lastDays } from "@/features/analytics/application/data";
import { listSites } from "@/features/sites/application/sites";
import type { AccessScope } from "@/features/identity/domain/access";
import { db } from "@/infrastructure/db";

export type Query = Record<string, string | string[] | undefined>;
export const one = (query: Query, name: string) => (typeof query[name] === "string" && query[name] ? (query[name] as string) : undefined);

/** The dates and site chosen in the address bar, defaulting to the last 30 days of everything. */
export async function filters(scope: AccessScope, query: Query) {
  const month = lastDays(30);
  const sites = await listSites(db(), scope);
  const site = Number(one(query, "site"));
  return {
    sites,
    range: { from: one(query, "from") ?? month.from, to: one(query, "to") ?? month.to, siteId: Number.isInteger(site) && site > 0 ? site : undefined },
    chosen: { from: one(query, "from"), to: one(query, "to") },
  };
}
