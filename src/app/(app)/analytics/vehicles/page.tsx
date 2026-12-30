import type { Metadata } from "next";
import Link from "next/link";
import { AutoForm } from "@/components/app/auto-form";
import { DataTable } from "@/components/charts/data-table";
import { fleetRegister } from "@/features/analytics/application/fleet-register";
import { DOCUMENT_KEYS, type DocumentKey } from "@/features/plant/domain/expiry";
import { machinesBehind, PAPER_NAMES, PAPER_STATES, STATES } from "@/features/plant/domain/fleet-summary";
import { countBy, label } from "@/features/plant/domain/register-stats";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { AnalyticsHead } from "../filter-bar";
import { one } from "../filters";
import { refusable } from "../refusal";

export const metadata: Metadata = { title: "Vehicles and machinery" };

export default async function Vehicles({ searchParams }: PageProps<"/analytics/vehicles">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.view")) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const known = (name: string, list: object) => { const value = one(query, name); return value && Object.hasOwn(list, value) ? value : undefined; };
  const filter = { type: one(query, "type"), state: known("state", STATES), doc: known("doc", PAPER_NAMES), paper: known("paper", PAPER_STATES) };
  const siteId = Number(one(query, "site")) || undefined;
  const sites = await listSites(db(), scope);
  const { data: machines, problem } = await refusable(() => fleetRegister(db(), scope, siteId));
  const found = machinesBehind(machines ?? [], filter);
  const bySite = filter.state === "breakdown" || filter.state === "idle";
  const heading = bySite ? `${filter.type ?? "All vehicles"} · ${STATES[filter.state as "breakdown" | "idle"]}` : "Vehicles and machinery";
  const values = { site: siteId ? String(siteId) : "", type: filter.type ?? "", state: filter.state ?? "", doc: filter.doc ?? "", paper: filter.paper ?? "" };
  const choice = (name: keyof typeof values, all: string, options: [string, string][]) => (
    <select name={name} aria-label={all} defaultValue={values[name]}><option value="">{all}</option>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
  );
  const paper = (m: (typeof found)[number], key: DocumentKey) => (key === "taxOn" && m.taxLifetime ? "Lifetime" : m[key]);
  return (
    <>
      <AnalyticsHead scope={scope} here="/analytics" title={heading} />
      <AutoForm action="/analytics/vehicles" className="pfilters pfilters--row" label="Narrow the vehicles" values={values}>
        {sites.length > 1 && choice("site", "All sites", sites.map((s) => [String(s.id), s.name]))}
        {choice("type", "All categories", countBy(machines ?? [], (m) => label(m.type)).map((t) => [t.label, t.label]))}
        {choice("state", "Working or not", Object.entries(STATES))}
        {choice("doc", "Any document", DOCUMENT_KEYS.map((key) => [key, PAPER_NAMES[key]]))}
        {choice("paper", "Any document status", Object.entries(PAPER_STATES))}
        <Link href="/analytics/vehicles">Clear</Link>
      </AutoForm>
      {problem && <p role="alert">{problem}</p>}
      {machines && <DataTable key={JSON.stringify(values)} noun="vehicle"
        columns={[{ label: "Number" }, { label: "Category" }, { label: "Site" }, { label: "Make and model" }, { label: "Now" }, { label: "Last entry" }, ...DOCUMENT_KEYS.map((key) => ({ label: PAPER_NAMES[key] }))]}
        rows={found.map((m) => ({ id: String(m.id), href: `/assets/${m.id}`, group: bySite ? { id: m.siteId === null ? "unassigned" : String(m.siteId), label: m.site || "No site" } : undefined, cells: [m.registration || m.chassis || "No number", label(m.type), m.site || "No site", [m.make, m.model].filter(Boolean).join(" "), STATES[m.state], m.lastEntry, ...DOCUMENT_KEYS.map((key) => { const date = paper(m, key); return date && m.papers[key] === "expired" ? `${date} expired` : date && m.papers[key] === "due" ? `${date} due` : date; })] }))} />}
    </>
  );
}
