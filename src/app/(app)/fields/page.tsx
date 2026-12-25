import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { listFields } from "@/features/fields/application/fields";
import { ENTITIES, FIELD_TYPES } from "@/features/fields/domain/custom";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { addField, changeField } from "./actions";

export const metadata: Metadata = { title: "Custom fields" };

export default async function Fields() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("field.manage")) return <h1>Not available to your role</h1>;
  const fields = await listFields(db());
  return (
    <>
      <h1>Custom fields</h1>
      <div className="card">
        <ActionForm action={addField} submit="Add field">
          <label>Add it to<select name="entity">{Object.entries(ENTITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Name<input name="label" required maxLength={60} autoComplete="off" /></label>
          <label>Kind<select name="type">{Object.entries(FIELD_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Choices, one per line (for Choice)<textarea name="options" rows={3} /></label>
          <label className="check"><input type="checkbox" name="required" />Must be filled in</label>
        </ActionForm>
      </div>
      {fields.map((f) => (
        <details key={f.id} className="panel">
          <summary>
            <strong>{f.label}</strong>
            <span>{ENTITIES[f.entity]} · {FIELD_TYPES[f.type]}{f.required ? " · required" : ""}{f.archived ? " · archived" : ""}</span>
          </summary>
          <ActionForm action={changeField.bind(null, f.id)} submit="Save">
            <label className="check"><input type="checkbox" name="required" defaultChecked={f.required} />Must be filled in</label>
            <label className="check"><input type="checkbox" name="archived" defaultChecked={f.archived} />Archived: hide from forms, keep old values</label>
          </ActionForm>
        </details>
      ))}
    </>
  );
}
