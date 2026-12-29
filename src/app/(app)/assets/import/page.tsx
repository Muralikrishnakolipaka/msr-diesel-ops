import type { Metadata } from "next";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import machines" };

export default async function Import() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.manage") || scope.sites !== "all") return <h1>Not available to your role</h1>;
  // On a new installation every site in the file is missing, so adding them is the only useful default.
  const addSites = scope.permissions.has("site.manage") && (await listSites(db(), scope)).length === 0;
  return (
    <>
      <h1>Import the register</h1>
      <p>Choose the file, preview it, then import. Nothing is written until you press Import.</p>
      <ImportForm addSites={addSites} />
    </>
  );
}
