"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { FileField } from "@/components/app/file-field";
import { runImport, type ImportState } from "./actions";

export function ImportForm({ addSites }: { addSites: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const selectedFile = useRef<File | null>(null);
  const [state, setState] = useState<ImportState>({});
  const [pending, start] = useTransition();
  const [chosen, setChosen] = useState(false);

  const run = (commit: boolean) => {
    const data = new FormData(form.current!);

    // Retain the originally selected file even if the file input resets.
    if (selectedFile.current) {
      data.set("file", selectedFile.current, selectedFile.current.name);
    }

    start(async () => {
      try {
        setState(await runImport(commit, data));
      } catch {
        setState({ error: "The server did not answer as expected. Check your connection, wait half a minute and try again." });
      }
    });
  };

  const { summary, committed } = state;

  return (
    <>
      <form
        ref={form}
        className="form card"
        onSubmit={(e) => {
          e.preventDefault();
          run(false);
        }}
        onChange={() => setState({})}
      >
        <FileField
          label="Excel or CSV file"
          hint="or drag it here (.xlsx or .csv, at most 5 MB)"
          name="file"
          accept=".xlsx,.csv"
          required
          onFile={(file) => {
            selectedFile.current = file;
            setChosen(Boolean(file));
          }}
        />

        {summary && summary.sheets.length > 1 && (
          <label>
            Sheet
            <select name="sheet" defaultValue={summary.sheet}>
              {summary.sheets.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}

        <label className="check">
          <input type="checkbox" name="withProblems" />
          Also import rows with problems, leaving what cannot be read empty
        </label>

        <label className="check">
          <input type="checkbox" name="createSites" defaultChecked={addSites} />
          Add sites named in the file that do not exist yet
        </label>

        <button
          type="button"
          className="button button--quiet"
          disabled={pending || !chosen}
          onClick={() => run(false)}
        >
          {pending ? "Reading…" : "Preview"}
        </button>

        {summary && committed === false && summary.adding > 0 && (
          <button
            type="button"
            className="button"
            disabled={pending}
            onClick={() => run(true)}
          >
            Import {summary.adding} machines
          </button>
        )}
      </form>

      {state.error && <p className="form__error" role="alert">{state.error}</p>}

      {summary && (
        <section className="card" aria-live="polite">
          <p>
            <strong>
              {committed
                ? `Imported ${summary.adding} machines.`
                : `${summary.adding} machines would be added.`}
            </strong>{" "}
            Sheet “{summary.sheet}” has {summary.total}; {summary.alreadyThere}{" "}
            already in the register, {summary.skipped} left out because of
            problems.
          </p>

          {!committed && summary.needSites > 0 && (
            <div className="form__error" role="alert">
              <p>
                {summary.needSites} rows are left out because their sites are not in the app yet. On a new installation that is
                every row.
              </p>
              <button
                type="button"
                className="button"
                disabled={pending}
                onClick={() => {
                  (form.current!.elements.namedItem("createSites") as HTMLInputElement).checked = true;
                  run(false);
                }}
              >
                Add the {summary.newSites.length} sites and preview again
              </button>
            </div>
          )}

          {summary.newSites.length > 0 && (
            <p>Sites not in the app: {summary.newSites.join(", ")}.</p>
          )}

          {summary.newTypes.length > 0 && (
            <p>New machine types: {summary.newTypes.join(", ")}.</p>
          )}

          {committed && <p><Link href="/assets">Open the register</Link></p>}

          <div className="scroll">
            <table className="table">
              <thead>
                <tr><th>Row</th><th>Machine</th><th>Site</th><th>Result</th></tr>
              </thead>
              <tbody>
                {summary.rows.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    <td>{r.machine}</td>
                    <td>{r.site}</td>
                    <td className={r.result === "left out" ? "form__error" : undefined}>
                      {[r.result === "add" ? (committed ? "Imported" : "Will be added") : r.result === "left out" ? "Left out" : "Already there", ...r.problems].join(". ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
