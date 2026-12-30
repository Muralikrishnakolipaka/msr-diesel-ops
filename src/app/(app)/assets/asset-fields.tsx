import { CustomInputs } from "@/components/app/custom-inputs";
import type { FieldDefinition } from "@/features/fields/domain/custom";
import type { AssetView } from "@/features/plant/application/assets";
import { DOCUMENTS } from "@/features/plant/domain/expiry";

interface Props {
  asset?: AssetView;
  types: { id: number; label: string; active: boolean }[];
  statuses: { id: number; label: string; active: boolean }[];
  reasons: { id: number; label: string; active: boolean }[];
  fields: FieldDefinition[];
}

export function AssetFields({ asset, types, statuses, reasons, fields }: Props) {
  const text = (name: "make" | "model" | "registration" | "chassis" | "engine" | "owner" | "remarks", label: string, max: number) => (
    <label>{label}<input name={name} defaultValue={asset?.[name] ?? ""} maxLength={max} autoComplete="off" /></label>
  );
  return (
    <>
      <div className="grid2 pairs">
        <label>
          Machine type
          <select name="typeId" defaultValue={asset?.typeId ?? ""} required>
            <option value="" disabled>Choose</option>
            {types.filter((t) => t.active || t.id === asset?.typeId).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        {text("registration", "Serial or registration number", 40)}
        {text("make", "Make", 80)}
        {text("model", "Model or description", 160)}
        <label>Year<input name="year" type="number" min={1950} max={2100} defaultValue={asset?.year ?? ""} /></label>
        {text("owner", "Registered owner", 120)}
        {text("chassis", "Chassis number", 60)}
        {text("engine", "Engine number", 60)}
        <label>
          Status
          <select name="statusId" defaultValue={asset?.statusId ?? ""}>
            <option value="">—</option>
            {statuses.filter((s) => s.active || s.id === asset?.statusId).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label>
          Reason if idle or broken down
          <input name="statusReason" list="reasons" defaultValue={asset?.statusReason} maxLength={300} />
          <datalist id="reasons">{reasons.filter((r) => r.active).map((r) => <option key={r.id} value={r.label} />)}</datalist>
        </label>
      </div>
      <fieldset className="grid2 pairs pairs--dates">
        <legend>Documents valid until</legend>
        {Object.entries(DOCUMENTS).map(([key, label]) => (
          <label key={key}>{label}<input type="date" name={key} defaultValue={asset?.[key as keyof typeof DOCUMENTS] ?? ""} /></label>
        ))}
        <label className="check"><input type="checkbox" name="taxLifetime" defaultChecked={asset?.taxLifetime} />Lifetime tax paid</label>
        <label>RC or invoice date<input type="date" name="registeredOn" defaultValue={asset?.registeredOn ?? ""} /></label>
      </fieldset>
      {text("remarks", "Remarks", 500)}
      <CustomInputs fields={fields.filter((f) => f.entity === "asset")} values={asset?.custom ?? {}} />
    </>
  );
}
