"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/form-state";

interface Props {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  children?: ReactNode;
  quiet?: boolean;
}

/** A form that reports what happened next to its button and keeps what was typed when it fails. */
export function ActionForm({ action, submit, children, quiet }: Props) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form
      className="form"
      // Pressed before the scripts load, the browser sends the form itself: never by address.
      method="post"
      onSubmit={(event) => {
        // Submitting by hand stops React clearing the fields after a refusal.
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        startTransition(() => run(form));
      }}
    >
      {children}
      <button type="submit" className={quiet ? "button button--quiet" : "button"} disabled={pending}>
        {pending ? "Working…" : submit}
      </button>
      {state.error && <p className="form__error" role="alert">{state.error}</p>}
      {state.message && (
        <p className="form__done" role="status">
          {state.message}
          {state.secret && <strong className="form__secret">{state.secret}</strong>}
        </p>
      )}
    </form>
  );
}
