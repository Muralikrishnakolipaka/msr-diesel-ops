import type { Metadata } from "next";
import Link from "next/link";
import { DataTable } from "@/components/charts/data-table";
import { listAssets } from "@/features/plant/application/assets";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { assetChoices } from "./choices";

export const metadata: Metadata = { title: "Machines" };

export default async function Assets({ searchParams }: PageProps<"/assets">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.view")) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const one = (name: string) => (typeof query[name] === "string" ? (query[name] as string) : "");
  const id = (name: string) => Number(one(name)) || undefined;
  const filter = { siteId: id("site"), typeId: id("type"), statusId: id("status"), search: one("q"), gone: one("gone") === "1" };
  const [assets, { types, statuses, sites }] = await Promise.all([listAssets(db(), scope, filter), assetChoices(scope)]);
  const manages = scope.permissions.has("asset.manage");

  const select = (name: string, label: string, options: { id: number; text: string }[], value?: number) => (
    <label>
      {label}
      <select name={name} defaultValue={value ?? ""}>
        <option value="">All</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.text}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <h1>Plant and machinery</h1>
      {manages && (
        <div className="panel__actions">
          <Link className="button" href="/assets/new">Add a machine</Link>
          <Link className="button button--quiet" href="/assets/new-many">Add several</Link>
          {scope.sites === "all" && <Link className="button button--quiet" href="/assets/import">Import from Excel</Link>}
        </div>
      )}
      <form className="form card filters" method="get">
        {select("site", "Site", sites.map((s) => ({ id: s.id, text: s.name })), filter.siteId)}
        {select("type", "Type", types.map((t) => ({ id: t.id, text: t.label })), filter.typeId)}
        {select("status", "Status", statuses.map((s) => ({ id: s.id, text: s.label })), filter.statusId)}
        <label>Search number, make or model<input name="q" defaultValue={filter.search} maxLength={40} /></label>
        <label className="check"><input type="checkbox" name="gone" value="1" defaultChecked={filter.gone} />Sold and retired only</label>
        <div className="filters__actions"><button className="button button--small">Show</button></div>
      </form>
      <p><Link href="/analytics/register">See charts for the whole register</Link></p>
      <DataTable
        noun="machine"
        columns={[{ label: "Number" }, { label: "Type" }, { label: "Site" }, { label: "Make" }, { label: "Model" }, { label: "Year", numeric: true, plain: true }, { label: "Status" }, { label: "Owner" }]}
        rows={assets.map((a) => ({
          id: String(a.id),
          href: `/assets/${a.id}`,
          cells: [a.registration || a.chassis || "No number", a.type, a.site, a.make, a.model, a.year, a.soldOn ? `Sold ${a.soldOn}` : a.status, a.owner],
        }))}
      />
    </>
  );
}
