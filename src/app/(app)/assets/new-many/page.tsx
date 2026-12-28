import type { Metadata } from "next";
import { requireUser } from "../../../session";
import { assetChoices } from "../choices";
import { ManyForm } from "./many-form";

export const metadata: Metadata = { title: "Add several machines" };

export default async function NewAssets() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.manage")) return <h1>Not available to your role</h1>;
  const { types, sites } = await assetChoices(scope);
  return (
    <>
      <h1>Add several machines</h1>
      <p className="hint">All go to one site. Add documents and other details on each machine afterwards.</p>
      <ManyForm types={types.filter((t) => t.active)} sites={sites} needsSite={scope.sites !== "all"} />
    </>
  );
}
