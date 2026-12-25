import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/app/action-form";
import { Refused } from "@/features/identity/domain/access";
import { today } from "@/features/operations/domain/report";
import { getAsset } from "@/features/plant/application/assets";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../session";
import { disposeAsset, editAsset, moveAsset } from "../actions";
import { AssetFields } from "../asset-fields";
import { assetChoices } from "../choices";

export const metadata: Metadata = { title: "Machine" };

export default async function Asset({ params }: PageProps<"/assets/[id]">) {
  const { id } = await params;
  const { scope } = await requireUser();
  if (!/^\d{1,9}$/.test(id)) notFound();
  let found: Awaited<ReturnType<typeof getAsset>>;
  try {
    found = await getAsset(db(), scope, Number(id));
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return <><h1>Machine</h1><p role="alert">{error.message}</p></>;
  }
  const { asset, moves } = found;
  const choices = await assetChoices(scope);
  const manages = scope.permissions.has("asset.manage");
  const gone = asset.soldOn !== null || asset.retired;

  return (
    <>
      <h1>{[asset.type, asset.registration].filter(Boolean).join(" ") || "Machine"}</h1>
      <p>{asset.site || "No site"}{asset.soldOn ? ` · sold on ${asset.soldOn}` : ""}{asset.retired ? " · retired" : ""}</p>
      <div className="card">
        {manages ? (
          <ActionForm key={asset.version} action={editAsset.bind(null, asset.id, asset.version)} submit="Save changes">
            <AssetFields {...choices} asset={asset} />
          </ActionForm>
        ) : (
          <form className="form">
            <fieldset disabled style={{ border: 0 }}><AssetFields {...choices} asset={asset} /></fieldset>
          </form>
        )}
      </div>

      {manages && !gone && (
        <details className="panel">
          <summary>Move to another site</summary>
          <ActionForm action={moveAsset.bind(null, asset.id)} submit="Move">
            <label>
              To
              <select name="siteId" defaultValue="">
                <option value="">No site</option>
                {choices.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label>Date<input type="date" name="on" defaultValue={today()} max={today()} required /></label>
          </ActionForm>
        </details>
      )}
      {manages && (
        <details className="panel">
          <summary>{gone ? "Bring back into use" : "Sold or retired"}</summary>
          {gone ? (
            <ActionForm action={disposeAsset.bind(null, asset.id, "back")} submit="Bring back" />
          ) : (
            <div className="panel__actions">
              <ActionForm action={disposeAsset.bind(null, asset.id, "sold")} submit="Mark sold" quiet>
                <label>Sold on<input type="date" name="on" defaultValue={today()} max={today()} required /></label>
              </ActionForm>
              <ActionForm action={disposeAsset.bind(null, asset.id, "retired")} submit="Retire" quiet />
            </div>
          )}
        </details>
      )}
      <details className="panel">
        <summary>Where it has been</summary>
        <ul className="history">
          {moves.map((m) => <li key={m.id}><strong>{m.site}</strong>: {m.from} to {m.to ?? "now"} ({m.by})</li>)}
        </ul>
      </details>
    </>
  );
}
