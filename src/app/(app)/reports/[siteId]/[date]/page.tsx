import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/app/action-form";
import { listItems } from "@/features/operations/application/lists";
import { siteManagerReadOnly } from "@/features/operations/application/report-access";
import { requestsFor } from "@/features/operations/application/requests";
import { isSupervisor, mayChange, reportHistory } from "@/features/operations/application/reports";
import { timeNow, windowOpen } from "@/features/operations/domain/entry";
import { getSettings } from "@/features/settings/application/settings";
import { addDays, changes, today, type Snapshot } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { adjustStock, removeReport, verifyReport } from "../../actions";
import { load } from "./load";
import { ReportForm } from "./report-form";
import { Requests } from "./requests";
import { Sheet } from "./sheet";
import { SubmitButton } from "./submit-button";
import { Where } from "./where";

export const metadata: Metadata = { title: "Daily report" };

const ACTIONS: Record<string, string> = {
  "report.created": "Entered", "report.changed": "Changed", "report.submitted": "Submitted",
  "report.verified": "Verified", "report.removed": "Removed", "stock.adjusted": "Stock adjusted",
};
const when = (at: Date) => at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function ReportPage({ params }: PageProps<"/reports/[siteId]/[date]">) {
  const { scope, view, refused } = await load(params);
  if (!view) return <><h1>Daily report</h1><p role="alert">{refused}</p></>;

  const { site, date, report } = view;
  const base = `/reports/${site.id}` as const;
  const beforeStart = view.openingDate !== null && date < view.openingDate;
  const { entryFrom, entryTo } = await getSettings(db());
  const supervisor = isSupervisor(scope);
  const readOnly = siteManagerReadOnly(scope, date, report?.status ?? null);
  const closed = !readOnly && supervisor && !windowOpen(timeNow(), entryFrom, entryTo);
  const asRequest = !readOnly && supervisor && scope.permissions.has("report.create") && site.active && !beforeStart
    && (closed || view.locked || (report !== null && report.status !== "draft"));
  const editable = !readOnly && !asRequest && site.active && !beforeStart && mayChange(scope, view.locked, report?.status ?? null);
  const requests = await requestsFor(db(), scope, site.id, date, report && { ...report, lines: report.lines });
  const waiting = requests.some((r) => r.status === "pending");
  const history = report ? await reportHistory(db(), scope, site.id, report.id) : [];
  const can = scope.permissions;
  const sent = report !== null && report.status !== "draft";
  const form = (editable || asRequest) && !(asRequest && waiting) ? (
    <ReportForm
      siteId={site.id}
      date={date}
      report={report}
      opening={view.opening}
      asksOpening={!view.openingDate || view.openingDate === date}
      lastClose={view.lastClose}
      vehicleTypes={await listItems(db(), scope, "vehicle_type")}
      machines={view.machines}
      customFields={view.fields}
      canSubmit={can.has("report.create") && (report?.status ?? "draft") === "draft"}
      asRequest={asRequest}
    />
  ) : null;

  return (
    <>
      <h1>{site.name}</h1>
      <nav className="days" aria-label="Choose day">
        <Link href={`${base}/${addDays(date, -1)}`}>← Previous day</Link>
        <strong>{date}{date === today() ? " (today)" : ""}</strong>
        {date < today() ? <Link href={`${base}/${addDays(date, 1)}`}>Next day →</Link> : <span />}
      </nav>
      <p><span className={`badge badge--${report?.status ?? "none"}`}>{report?.status ?? "not entered"}</span>
        {report?.submittedBy && ` Submitted by ${report.submittedBy}.`}{report?.verifiedBy && ` Verified by ${report.verifiedBy}.`}</p>

      {view.flags.length > 0 && (
        <ul className="flags" aria-label="To check">{view.flags.map((flag) => <li key={flag}>{flag}</li>)}</ul>
      )}

      {report?.place && <Where place={report.place} />}
      {readOnly && report && <p role="status">This report is read-only. Ask the office if a correction is needed.</p>}
      {closed && <p role="status">Entry is open from {entryFrom} to {entryTo}. Outside those hours, send a change request.</p>}
      <Requests requests={requests} canDecide={scope.permissions.has("report.verify")} />

      {asRequest && waiting ? <p>Your change is waiting for the office.</p> : editable || asRequest ? (
        sent ? (
          <details className="panel">
            <summary>{asRequest ? "Request a change" : "Change this report"}</summary>
            {form}
          </details>
        ) : form
      ) : !report ? (
        <p>
          {beforeStart
            ? `This site's stock starts on ${view.openingDate}. Earlier days cannot be entered.`
            : view.locked ? "This day is locked. Ask an administrator to enter it." : "No report has been entered for this day."}
        </p>
      ) : null}

      {/* The list always reflects saved server data, not the editor's local draft. */}
      {report && (
        <>
          <h2>{sent ? "Submitted vehicle entries" : "Saved vehicle entries"} ({report.lines.length})</h2>
          <Sheet report={report} fields={view.fields} />
        </>
      )}

      {report && (
        <div className="panel__actions">
          {report.status === "submitted" && can.has("report.verify") && (
            <ActionForm action={verifyReport.bind(null, site.id, date, report.version)} submit="Verify" />
          )}
          {report.status === "draft" && !readOnly && !editable && !asRequest && can.has("report.create") && (
            <SubmitButton siteId={site.id} date={date} version={report.version} />
          )}
          <Link className="button button--quiet" href={`${base}/${date}/print`}>Print view</Link>
          {can.has("report.export") && <a className="button button--quiet" href={`${base}/${date}/excel`}>Download Excel</a>}
        </div>
      )}

      {report && can.has("stock.adjust") && !view.locked && (
        <details className="panel">
          <summary>Adjust stock (tank dip)</summary>
          <ActionForm action={adjustStock.bind(null, site.id, date)} submit="Record adjustment">
            <label>Litres to add (use a minus to take away)<input name="litres" type="number" step="any" required /></label>
            <label>Reason<input name="reason" required maxLength={300} /></label>
          </ActionForm>
        </details>
      )}
      {report && can.has("report.delete") && !view.locked && (
        <details className="panel">
          <summary>Remove this report</summary>
          <ActionForm action={removeReport.bind(null, site.id, date)} submit="Remove report" quiet>
            <label>Reason<input name="reason" required maxLength={300} /></label>
          </ActionForm>
        </details>
      )}

      {history.length > 0 && (
        <details className="panel">
          <summary>History</summary>
          <ol className="history">
            {history.map((entry) => {
              const after = (entry.after ?? {}) as Snapshot;
              const changed = entry.before && entry.after ? changes(entry.before as Snapshot, after).filter((c) => c.label !== "Reason") : [];
              return (
                <li key={String(entry.id)}>
                  <strong>{ACTIONS[entry.action] ?? entry.action}</strong> by {entry.actorName}, {when(entry.at)}
                  {after.Reason && <div>Reason: {after.Reason}</div>}
                  {changed.length > 0 && (
                    <ul>{changed.map((c) => <li key={c.label}>{c.label}: {c.from} → {c.to}</li>)}</ul>
                  )}
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </>
  );
}
