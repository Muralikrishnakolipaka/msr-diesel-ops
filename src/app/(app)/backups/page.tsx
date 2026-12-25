import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { KIND_NAMES, listDestinations } from "@/features/backup/application/destinations";
import { backupWarning, getPlan, listRuns } from "@/features/backup/application/runs";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { one } from "../analytics/filters";
import { backUpNow, saveDrive, savePlan, saveS3 } from "./actions";
import { redirectUri } from "./drive/redirect-uri";

export const metadata: Metadata = { title: "Backups" };

const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const seconds = (from: Date, to: Date) => `${Math.max(1, Math.round((to.getTime() - from.getTime()) / 1000))} s`;
const STATUS = { queued: "Waiting", running: "Running", succeeded: "Good", failed: "Failed" };

export default async function Backups({ searchParams }: PageProps<"/backups">) {
  const { scope } = await requireUser();
  const mayRun = scope.permissions.has("backup.run");
  const mayManage = scope.permissions.has("backup.manage");
  if (!mayRun && !mayManage) return <h1>Not available to your role</h1>;
  const drive = one(await searchParams, "drive");
  const [warning, runs, plan, destinations] = await Promise.all([
    backupWarning(db()), listRuns(db(), scope), getPlan(db()), mayManage ? listDestinations(db(), scope) : null,
  ]);
  const { s3, gdrive } = destinations ?? { s3: null, gdrive: null };

  return (
    <>
      <h1>Backups</h1>
      {/* A warning shows in the banner above, on every screen. */}
      {!warning && <p role="status">The latest backup is good.</p>}
      {!process.env.BACKUP_PUBLIC_KEY && <p className="flags">No encryption key is set, so backups cannot run. On your own computer run <code>./scripts/backup-key.sh</code>; on a server see the backup runbook.</p>}
      {drive === "connected" && <p className="form__done" role="status">Google Drive is connected.</p>}
      {drive === "failed" && <p className="form__error" role="alert">Google Drive was not connected. Check the client details and try again.</p>}
      {mayRun && <ActionForm action={backUpNow} submit="Back up now">{null}</ActionForm>}

      <h2>History</h2>
      {runs.length === 0 ? <p>No backups yet.</p> : (
        <div className="scroll card">
          <table className="table">
            <thead><tr><th>Asked</th><th>By</th><th>Result</th><th>Size</th><th>Took</th><th>Sent to</th></tr></thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{when.format(r.queuedAt)}</th>
                  <td>{r.requestedBy}</td>
                  <td>{STATUS[r.status]}{r.error && <span className="hint"> · {r.error}</span>}</td>
                  <td>{r.bytes ? size(r.bytes) : "—"}</td>
                  <td>{r.startedAt && r.finishedAt ? seconds(r.startedAt, r.finishedAt) : "—"}</td>
                  <td>{r.uploads.map((u) => `${KIND_NAMES[u.destination]}${u.status === "failed" ? " (failed)" : u.removedAt ? " (since removed)" : ""}`).join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mayManage && (
        <>
          <h2>Schedule</h2>
          <div className="card">
            <ActionForm action={savePlan} submit="Save schedule">
              <label>Daily at (India time)<input type="time" name="time" defaultValue={plan.time} required /></label>
              <label>Keep daily backups for (days)<input type="number" name="keepDaily" defaultValue={plan.keepDaily} min={1} max={366} required /></label>
              <label>Keep one a month for (months)<input type="number" name="keepMonthly" defaultValue={plan.keepMonthly} min={0} max={120} required /></label>
            </ActionForm>
          </div>

          <h2>Where backups go</h2>
          <details className="panel">
            <summary><strong>{KIND_NAMES.s3}</strong><span>{s3 ? (s3.enabled ? "On" : "Off") : "Not set up"}</span></summary>
            <ActionForm action={saveS3} submit="Save S3 storage">
              <label>Storage address<input type="url" name="endpoint" defaultValue={s3?.endpoint} placeholder="https://s3.ap-south-1.amazonaws.com" required /></label>
              <label>Region<input name="region" defaultValue={s3?.region} required /></label>
              <label>Bucket<input name="bucket" defaultValue={s3?.bucket} required /></label>
              <label>Folder (optional)<input name="prefix" defaultValue={s3?.prefix} placeholder="backups/" /></label>
              <label>Access key id<input name="accessKeyId" defaultValue={s3?.accessKeyId} autoComplete="off" required /></label>
              <label>Secret access key<input type="password" name="secretAccessKey" autoComplete="new-password" required={!s3} /><span className="hint">{s3 ? "Saved and not shown. Leave empty to keep it." : "Stored encrypted and never shown again."}</span></label>
              <label className="check"><input type="checkbox" name="enabled" defaultChecked={s3?.enabled ?? true} />Send backups here</label>
            </ActionForm>
          </details>
          <details className="panel">
            <summary><strong>{KIND_NAMES.gdrive}</strong><span>{gdrive ? (!gdrive.connected ? "Not connected" : gdrive.enabled ? "On" : "Off") : "Not set up"}</span></summary>
            <ol className="hint">
              <li>In Google Cloud Console, create a project and switch on the Google Drive API.</li>
              <li>Set up the consent screen. Publish the app, or Google ends the permission after 7 days.</li>
              <li>Create an OAuth client of type Web application with this redirect address: <code>{redirectUri()}</code></li>
              <li>Save its client id and secret here, press Connect Google Drive, then Back up now.</li>
            </ol>
            <ActionForm action={saveDrive} submit="Save Google details">
              <label>Client id<input name="clientId" defaultValue={gdrive?.clientId} autoComplete="off" required /></label>
              <label>Client secret<input type="password" name="clientSecret" autoComplete="new-password" required={!gdrive} /><span className="hint">{gdrive ? "Saved and not shown. Leave empty to keep it." : "From your Google Cloud project."}</span></label>
              <label className="check"><input type="checkbox" name="enabled" defaultChecked={gdrive?.enabled ?? true} />Send backups here</label>
            </ActionForm>
            {/* A full page load: the address leaves for Google. */}
            {gdrive && <a className="button button--quiet" href="/backups/drive/start">{gdrive.connected ? "Connect again" : "Connect Google Drive"}</a>}
          </details>
        </>
      )}
    </>
  );
}
