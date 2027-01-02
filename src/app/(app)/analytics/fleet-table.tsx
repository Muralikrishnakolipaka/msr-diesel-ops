/** Fleet category cards and register insights use the same authorised fleet. */
import { ChartCard, Donut, Stacks } from "@/components/charts/charts";
import { registerStats } from "@/features/plant/domain/register-stats";
import { addDays, today } from "@/features/operations/domain/report";
import { getSettings } from "@/features/settings/application/settings";
import { fleetRegister } from "@/features/analytics/application/fleet-register";
import type { AccessScope } from "@/features/identity/domain/access";
import { DOCUMENT_KEYS } from "@/features/plant/domain/expiry";
import { fleetSummary, STATES, type MachineState } from "@/features/plant/domain/fleet-summary";
import { db } from "@/infrastructure/db";

import { FleetCards } from "./fleet-cards";

export async function FleetTable({ scope, siteId, download }: { scope: AccessScope; siteId?: number; download: boolean }) {
  const now = today();
  const [machines, settings] = await Promise.all([fleetRegister(db(), scope, siteId, now), getSettings(db())]);
  const summary = fleetSummary(machines);
  const stats = registerStats(machines, now, addDays(now, settings.warningDays));
  const registerLink = (key: string, value: string) => `/analytics/register?${new URLSearchParams({ [key]: value, ...(siteId && machines[0]?.site ? { site: machines[0].site } : {}) })}`;
  const fleetLink = (filter: Record<string, string>) => `/analytics/vehicles?${new URLSearchParams({ ...filter, ...(siteId ? { site: String(siteId) } : {}) })}`;
  return <>
    <FleetCards {...summary} siteId={siteId} download={download} />
    {machines.length > 0 && <section className="fleet-insights" aria-label="Fleet insights">
      <h2>Fleet insights</h2>
      <div className="fleet-insights__grid">
        <ChartCard title="Ownership"><Donut data={stats.byOwner.map(d => ({ ...d, href: registerLink("owner", d.label) }))} unit="machines" /></ChartCard>
        <ChartCard title="Age of the fleet"><Donut data={stats.byAge.map(d => ({ ...d, href: d.value ? registerLink("age", d.label) : undefined }))} unit="machines" /></ChartCard>
        <ChartCard title="Status"><Donut colors={{ Working: "var(--good)", Breakdown: "var(--bad)", Idle: "var(--warn)", "Not set": "var(--muted)" }} data={(Object.keys(STATES) as MachineState[]).map(state => ({ label: STATES[state], value: summary.all.states[state], href: summary.all.states[state] ? fleetLink({ state }) : undefined }))} unit="machines" /></ChartCard>
        <ChartCard title="Documents" sub="Each paper across the machines shown" className="fleet-insights__documents">
          <Stacks data={stats.documents.map((d, i) => ({
            label: d.label, parts: [
              { label: "In order", value: d.ok, tone: "good", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "ok" }) },
              { label: "Due soon", value: d.due, tone: "warn", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "due" }) },
              { label: "Expired", value: d.expired, tone: "bad", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "expired" }) },
              { label: "Not recorded", value: d.missing, tone: "none", href: fleetLink({ doc: DOCUMENT_KEYS[i], paper: "missing" }) },
            ],
          }))} />
        </ChartCard>
      </div>
    </section>}
  </>;
}
