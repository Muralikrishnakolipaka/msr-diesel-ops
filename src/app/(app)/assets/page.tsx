import type { Metadata } from "next";
import Link from "next/link";
import { AutoForm } from "@/components/app/auto-form";
import { DataTable } from "@/components/charts/data-table";
import { listAssets } from "@/features/plant/application/assets";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "Machines" };

export default async function Assets({ searchParams }: PageProps<"/assets">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.view")) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const one = (name: string) => (typeof query[name] === "string" ? (query[name] as string) : "");
  const id = (name: string) => Number(one(name)) || undefined;
  const filter = { siteId: id("site"), typeId: id("type"), statusId: id("status"), search: one("q"), gone: one("gone") === "1" };
  const assets = await listAssets(db(), scope, filter);
  const manages = scope.permissions.has("asset.manage");

  return (
    <>
      <div className="phead">
        <h1>Plant and machinery</h1>
        <div className="pfilters">
          <AutoForm action="/assets" label="Which machines" values={{ gone: filter.gone ? "1" : "" }}>
            <select name="gone" aria-label="Which machines" defaultValue={filter.gone ? "1" : ""}><option value="">In use</option><option value="1">Sold and retired</option></select>
          </AutoForm>
          {manages && <Link className="button" href="/assets/new">Add a machine</Link>}
          {manages && <Link className="button button--quiet" href="/assets/new-many">Add several</Link>}
          {manages && scope.sites === "all" && <Link className="button button--quiet" href="/assets/import">Import from Excel</Link>}
        </div>
      </div>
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
