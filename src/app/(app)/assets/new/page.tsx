import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { requireUser } from "../../../session";
import { addAsset } from "../actions";
import { AssetFields } from "../asset-fields";
import { assetChoices } from "../choices";

export const metadata: Metadata = { title: "Add a machine" };

export default async function NewAsset() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.manage")) return <h1>Not available to your role</h1>;
  const choices = await assetChoices(scope);
  return (
    <>
      <h1>Add a machine</h1>
      <div className="card">
        <ActionForm action={addAsset} submit="Add machine">
          <label>
            Site
            <select name="siteId" required={scope.sites !== "all"}>
              <option value="">No site</option>
              {choices.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <AssetFields {...choices} />
        </ActionForm>
      </div>
    </>
  );
}
