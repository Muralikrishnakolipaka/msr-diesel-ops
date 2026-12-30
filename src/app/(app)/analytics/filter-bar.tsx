/** The top of every analytics page: its name, the tabs this role may open, and the site and dates. */
import type { ReactNode } from "react";
import { AutoForm } from "@/components/app/auto-form";
import { dayReports } from "@/features/analytics/application/day-reports";
import { seesDiesel } from "@/features/analytics/application/overview";
import type { AccessScope } from "@/features/identity/domain/access";
import { type Chosen, keep, PERIODS } from "./filters";
import { Tabs } from "./tabs";

export type AnalyticsPage = "/analytics" | "/analytics/reports" | "/analytics/stock" | "/analytics/usage" | "/analytics/fleet" | "/analytics/register" | "/analytics/boards";

export function AnalyticsHead({ scope, here, title, chosen, dates = true, hidden = {}, side, children }: {
  scope: AccessScope; here: AnalyticsPage; title: string; chosen?: Chosen; dates?: boolean; hidden?: Record<string, string>; side?: ReactNode; children?: ReactNode;
}) {
  const diesel = seesDiesel(scope);
  const pages: [AnalyticsPage, string, boolean][] = [
    ["/analytics", "Overview", true],
    ["/analytics/reports", "Reports", dayReports(scope).length > 0],
    ["/analytics/stock", "Stock", diesel], ["/analytics/usage", "Usage", diesel], ["/analytics/fleet", "Fleet", diesel],
    ["/analytics/register", "Register", scope.permissions.has("asset.view") && scope.permissions.has("dashboard.view")],
    ["/analytics/boards", "My charts", scope.permissions.has("dashboard.view")],
  ];
  const carried = chosen ? keep(chosen) : "";
  return (
    <>
      <div className="phead"><h1>{title}</h1>{side}</div>
      <div className="pbar">
        <Tabs here={here} tabs={pages.filter(([, , may]) => may).map(([page, label]) => ({ page, label, href: page === "/analytics/register" ? page : `${page}${carried}` }))} />
        {chosen && (
          <AutoForm action={here} className="pfilters" label="Site and dates" values={{ site: chosen.range.siteId ? String(chosen.range.siteId) : "", period: chosen.period, from: chosen.range.from, to: chosen.range.to }}>
            {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
            {chosen.sites.length > 1 && (
              <select name="site" aria-label="Site" defaultValue={chosen.range.siteId ?? ""}>
                <option value="">All sites</option>
                {chosen.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {dates && (
              <select name="period" aria-label="Period" defaultValue={chosen.period}>
                {Object.entries(PERIODS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            )}
            {dates && chosen.period === "custom" && (
              <>
                <input type="date" name="from" aria-label="From" defaultValue={chosen.range.from} />
                <input type="date" name="to" aria-label="To" defaultValue={chosen.range.to} />
              </>
            )}
          </AutoForm>
        )}
        {children}
      </div>
    </>
  );
}
