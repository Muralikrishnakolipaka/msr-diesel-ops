"use client";

import { useState, useTransition } from "react";
import type { FormState } from "@/app/form-state";
import { submitReport } from "../../actions";
import { currentPlace } from "./place";

/** Submits a saved draft, with the location. */
export function SubmitButton({ siteId, date, version }: { siteId: number; date: string; version: number }) {
  const [result, setResult] = useState<FormState>({});
  const [pending, start] = useTransition();
  return (
    <>
      <button type="button" className="button" disabled={pending} onClick={() => start(async () => setResult(await submitReport(siteId, date, version, await currentPlace())))}>
        Submit
      </button>
      {result.error && <p className="form__error" role="alert">{result.error}</p>}
    </>
  );
}
