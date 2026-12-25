import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { addSite, editSite } from "../actions";

export const metadata: Metadata = { title: "Sites" };

function SiteFields({ name, code }: { name?: string; code?: string }) {
  return (
    <>
      <label>Site name<input name="name" defaultValue={name} required autoComplete="off" /></label>
      <label>Short code<input name="code" defaultValue={code} required autoComplete="off" maxLength={12} /></label>
    </>
  );
}

export default async function Sites() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("site.manage")) return <h1>Not available to your role</h1>;
  const sites = await listSites(db(), scope);

  return (
    <>
      <h1>Sites</h1>
      {scope.sites === "all" && (
        <details className="panel" open={sites.length === 0}>
          <summary>Add a site</summary>
          <ActionForm action={addSite} submit="Add site"><SiteFields /></ActionForm>
        </details>
      )}
      {sites.map((site) => (
        <details key={site.id} className="panel">
          <summary><strong>{site.name}</strong><span>{site.code}{site.active ? "" : " · closed"}</span></summary>
          <ActionForm action={editSite.bind(null, site.id)} submit="Save changes">
            <SiteFields name={site.name} code={site.code} />
            <label className="check"><input type="checkbox" name="active" defaultChecked={site.active} />Site is open</label>
          </ActionForm>
        </details>
      ))}
    </>
  );
}
