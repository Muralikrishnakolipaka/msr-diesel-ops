"use client";

import { useActionState } from "react";
import { checkActivity, type CheckState } from "./actions";

const date = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });
const PROBLEM = { changed: "was changed after it was written", missing: "has been deleted", "out of order": "does not follow the entry before it" } as const;

export function CheckLog() {
  const [state, action, busy] = useActionState<CheckState, FormData>(checkActivity, {});
  const { result } = state;
  const bad = result && (result.found > 0 || result.noted === false);
  return (
    <details className="panel" open={Boolean(result || state.error) || undefined}>
      <summary>Check the log</summary>
      <form action={action} className="form log-check-form">
        <p className="hint">Every entry is tied to the one before it. This works all the ties out again, and finds any entry changed or deleted in the database.</p>
        <label>Fingerprint you noted earlier (optional)<input name="noted" maxLength={40} autoComplete="off" placeholder="1A2B-3C4D-5E6F-7A8B-9C0D" /></label>
        <button className="button" disabled={busy}>{busy ? "Checking…" : "Check the log"}</button>
      </form>
      {state.error && <p role="alert" className="form__error">{state.error}</p>}
      {result && (
        <div role={bad ? "alert" : "status"} className="log-check">
          <p className={bad ? "form__error" : "form__done"}>
            {result.found > 0
              ? `${result.found} ${result.found === 1 ? "problem" : "problems"} found in ${result.linked.toLocaleString("en-IN")} entries.`
              : `No changed or deleted entries in ${result.linked.toLocaleString("en-IN")} checked.`}
          </p>
          {result.findings.length > 0 && <ul className="history">{result.findings.map((f) => <li key={f.entry + f.problem}>Entry {f.entry} {PROBLEM[f.problem]}</li>)}</ul>}
          {result.found > result.findings.length && <p className="hint">Only the first {result.findings.length} are listed.</p>}
          {result.noted === true && <p className="form__done">The fingerprint you noted is still part of this log.</p>}
          {result.noted === false && <p className="form__error">The fingerprint you noted is not in this log. Check that it was copied correctly. If it was, the log has been rebuilt, old entries have been removed, or the database was restored from an older backup.</p>}
          {result.waiting > 0 && <p className="hint">{result.waiting.toLocaleString("en-IN")} {result.waiting === 1 ? "entry is" : "entries are"} not tied in yet. This takes a few seconds; if the number stays, the background worker is not running.</p>}
          {result.fingerprint && <p>Fingerprint now: <strong className="log-check__mark">{result.fingerprint}</strong></p>}
          <p className="hint">Keep the fingerprint outside this server, for example in an email to the owner. {result.since && `Entries are protected from ${date.format(result.since)}; earlier ones are protected only from that day on.`}</p>
        </div>
      )}
    </details>
  );
}
