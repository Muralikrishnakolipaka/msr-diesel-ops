import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { FileField } from "@/components/app/file-field";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { saveSettings } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("setting.manage")) return <h1>Not available to your role</h1>;
  const s = await getSettings(db());
  const number = (name: "lockDays" | "warningDays" | "leadDays" | "unusualPercent", label: string, hint: string, min: number, max: number) => (
    <label>
      {label}
      <input type="number" name={name} defaultValue={s[name]} min={min} max={max} required inputMode="numeric" />
      <span className="hint">{hint}</span>
    </label>
  );
  return (
    <>
      <h1>Settings</h1>
      <div className="card">
        <ActionForm action={saveSettings} submit="Save settings">
          <label>Company name<input name="companyName" defaultValue={s.companyName} required maxLength={80} /></label>
          <FileField label="Logo" hint="PNG, JPEG or WebP, at most 1 MB. Leave empty to keep the current one." name="logo" accept="image/png,image/jpeg,image/webp" />
          {number("lockDays", "Lock period (days)", "Reports older than this need permission to change.", 0, 60)}
          {number("warningDays", "Expiry warning (days)", "How far ahead documents are listed as due.", 1, 180)}
          {number("leadDays", "Delivery lead time (days)", "Order-by date is this many days before diesel runs out.", 0, 30)}
          {number("unusualPercent", "Unusual-use threshold (%)", "Warn when use is this far above the usual.", 5, 200)}
          <fieldset className="grid2">
            <legend>Supervisor entry hours (India time)</legend>
            <label>Opens<input type="time" name="entryFrom" defaultValue={s.entryFrom} /></label>
            <label>Closes<input type="time" name="entryTo" defaultValue={s.entryTo} /></label>
            <p className="hint wide">Outside these hours, people who cannot verify reports send a change request. Leave both empty for no limit.</p>
          </fieldset>
        </ActionForm>
      </div>
    </>
  );
}
