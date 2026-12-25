import type { Metadata } from "next";
import Link from "next/link";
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
          {scope.sites === "all" && <Link className="button button--quiet" href="/assets/import">Import from Excel</Link>}
        </div>
      )}
      <form className="form card grid2" method="get">
        {select("site", "Site", sites.map((s) => ({ id: s.id, text: s.name })), filter.siteId)}
        {select("type", "Type", types.map((t) => ({ id: t.id, text: t.label })), filter.typeId)}
        {select("status", "Status", statuses.map((s) => ({ id: s.id, text: s.label })), filter.statusId)}
        <label>Search number, make or model<input name="q" defaultValue={filter.search} maxLength={40} /></label>
        <label className="check"><input type="checkbox" name="gone" value="1" defaultChecked={filter.gone} />Sold and retired only</label>
        <button className="button button--quiet">Show</button>
      </form>
      <p className="hint">{assets.length} machines</p>
      <ul className="rows">
        {assets.map((a) => (
          <li key={a.id}>
            <Link href={`/assets/${a.id}`}><strong>{a.type || "No type"}</strong> · {a.registration || a.model || "no number"}</Link>
            <span>{[a.site || "No site", a.status, a.soldOn && `sold ${a.soldOn}`].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
