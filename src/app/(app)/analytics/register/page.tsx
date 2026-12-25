import type { Metadata } from "next";
import Link from "next/link";
import { ChartCard, Columns, Donut, Matrix, RankBars, type Datum, Stacks } from "@/components/charts/charts";
import { DataTable } from "@/components/charts/data-table";
import { Tile } from "@/components/charts/tile";
import { listAssets } from "@/features/plant/application/assets";
import { AGE_BANDS, ageBand, label, makeLabel, matching, papersOf, type RegisterFilter, registerStats, type Share } from "@/features/plant/domain/register-stats";
import { addDays, today } from "@/features/operations/domain/report";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { AnalyticsTabs } from "../filter-bar";
import { one, type Query } from "../filters";

export const metadata: Metadata = { title: "Register analytics" };

const KEYS = ["site", "type", "make", "owner", "status", "age", "year", "papers"] as const;
const PAPERS = { expired: "Expired", due: "Due soon", ok: "In order", missing: "No dates recorded" } as const;
const NAMES: Record<(typeof KEYS)[number], string> = { site: "Site", type: "Machine type", make: "Make", owner: "Owner", status: "Status", age: "Age", year: "Year", papers: "Documents" };

export default async function Register({ searchParams }: PageProps<"/analytics/register">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.view")) return <h1>Not available to your role</h1>;
  const query: Query = await searchParams;
  const filter: RegisterFilter = Object.fromEntries(KEYS.map((key) => [key, one(query, key)]));
  const now = today();
  const { warningDays } = await getSettings(db());
  const warnBy = addDays(now, warningDays);
  const all = await listAssets(db(), scope);
  const assets = matching(all, filter, now, warnBy);
  const stats = registerStats(assets, now, warnBy);
  const everything = registerStats(all, now, warnBy);

  /** This page with one more filter, so a bar narrows everything to itself. */
  const href = (more: RegisterFilter) => {
    const next = new URLSearchParams(Object.entries({ ...filter, ...more }).filter((e): e is [string, string] => Boolean(e[1])));
    return `/analytics/register?${next}`;
  };
  const linked = (data: Share[], key: keyof RegisterFilter): Datum[] => data.map((d) => (d.value ? { ...d, href: href({ [key]: d.label }) } : d));

  const options: Record<(typeof KEYS)[number], [string, string][]> = {
    site: everything.bySite.map((s) => [s.label, s.label]),
    type: everything.byType.map((s) => [s.label, s.label]),
    make: everything.byMake.map((s) => [s.label, s.label]),
    owner: everything.byOwner.map((s) => [s.label, s.label]),
    status: everything.byStatus.map((s) => [s.label, s.label]),
    age: AGE_BANDS.map((band) => [band, band]),
    year: everything.byYear.map((s) => [s.label, s.label]),
    papers: Object.entries(PAPERS),
  };
  const chosen = KEYS.filter((key) => filter[key]);

  const sites = stats.bySite.slice(0, 8).map((s) => s.label);
  const types = stats.byType.slice(0, 8).map((s) => s.label);
  const cross = Map.groupBy(assets, (a) => `${label(a.type)}\n${label(a.site)}`);

  return (
    <>
      <h1>Register analytics</h1>
      <AnalyticsTabs here="/analytics/register" />
      <form className="form card filters" method="get">
        {KEYS.map((key) => (
          <label key={key}>{NAMES[key]}
            <select name={key} defaultValue={filter[key] ?? ""}>
              <option value="">All</option>
              {options[key].map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </label>
        ))}
        <div className="filters__actions">
          <button className="button button--small">Apply</button>
          {chosen.length > 0 && <Link className="button button--quiet button--small" href="/analytics/register">Clear</Link>}
        </div>
      </form>
      {chosen.length > 0 && (
        <p className="chips">
          {chosen.map((key) => (
            <Link key={key} href={href({ [key]: undefined })} aria-label={`Remove the ${NAMES[key]} filter`}>
              {NAMES[key]}: <b>{key === "papers" ? PAPERS[filter.papers as keyof typeof PAPERS] : filter[key]}</b> ✕
            </Link>
          ))}
        </p>
      )}

      <div className="tiles tiles--eight">
        <Tile label="Machines" value={stats.machines} icon="machine" note={chosen.length ? `of ${all.length} in the register` : "in use"} />
        <Tile label="Documents expired" value={stats.expired} icon="alert" note="machines with at least one" href={href({ papers: "expired" })} />
        <Tile label="Due soon" value={stats.due} icon="paper" note={`within ${warningDays} days`} href={href({ papers: "due" })} />
        <Tile label="Average age (years)" value={stats.averageAge} icon="trend" />
        <Tile label="Sites" value={stats.sites} icon="site" />
        <Tile label="Machine types" value={stats.types} icon="machine" />
        <Tile label="Makes" value={stats.makes} icon="machine" />
        <Tile label="No registration or chassis no." value={stats.unnumbered} icon="alert" />
      </div>

      {stats.machines === 0 ? <p className="card">No machine matches these filters.</p> : (
        <div className="board">
          <ChartCard title="By site" sub="Press a bar to narrow"><RankBars data={linked(stats.bySite, "site")} /></ChartCard>
          <ChartCard title="By machine type"><RankBars data={linked(stats.byType, "type")} /></ChartCard>
          <ChartCard title="By make"><RankBars data={linked(stats.byMake, "make")} /></ChartCard>
          <ChartCard title="Ownership"><Donut data={linked(stats.byOwner, "owner")} unit="machines" /></ChartCard>
          <ChartCard title="Age of the fleet"><Donut data={linked(stats.byAge, "age")} unit="machines" /></ChartCard>
          <ChartCard title="Status"><Donut data={linked(stats.byStatus, "status")} unit="machines" /></ChartCard>
          <ChartCard title="Year of manufacture" wide><Columns data={linked(stats.byYear, "year")} /></ChartCard>
          <ChartCard title="Documents" sub="Each paper across the machines shown" wide>
            <Stacks data={stats.documents.map((d) => ({
              label: d.label,
              parts: [
                { label: "In order", value: d.ok, tone: "good" }, { label: "Due soon", value: d.due, tone: "warn" },
                { label: "Expired", value: d.expired, tone: "bad" }, { label: "Not recorded", value: d.missing, tone: "none" },
              ],
            }))} />
          </ChartCard>
          <ChartCard title="Type by site" sub="The eight largest of each" wide>
            <Matrix rows={types} columns={sites} value={(type, site) => cross.get(`${type}\n${site}`)?.length ?? 0} href={(type, site) => href({ type, site })} />
          </ChartCard>
          <ChartCard title="How complete the register is" sub="Machines with each detail filled in" wide>
            <RankBars data={stats.completeness} open={9} of={stats.machines} />
          </ChartCard>
        </div>
      )}

      <h2>Machines</h2>
      <DataTable
        noun="machine"
        sort={{ column: 2 }}
        columns={[{ label: "Number" }, { label: "Type" }, { label: "Site" }, { label: "Make" }, { label: "Model" }, { label: "Year", numeric: true, plain: true }, { label: "Age band" }, { label: "Owner" }, { label: "Documents" }, { label: "Insurance until" }]}
        rows={assets.map((a) => ({
          id: String(a.id),
          href: `/assets/${a.id}`,
          cells: [a.registration || a.chassis || "No number", a.type, a.site, makeLabel(a.make), a.model, a.year, ageBand(a.year, Number(now.slice(0, 4))), a.owner, PAPERS[papersOf(a, now, warnBy)], a.insuranceOn],
        }))}
      />
    </>
  );
}
