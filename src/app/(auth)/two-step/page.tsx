import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { confirmCode } from "../actions";

export const metadata: Metadata = { title: "Enter your code" };

export default function TwoStep() {
  return (
    <>
      <h1>Enter your code</h1>
      <ActionForm action={confirmCode} submit="Continue">
        <label>
          Code from your authenticator app, or a backup code
          <input name="code" autoComplete="one-time-code" required autoFocus />
        </label>
        <label className="check">
          <input name="trust" type="checkbox" />
          Do not ask again on this phone for 30 days
        </label>
      </ActionForm>
    </>
  );
}
