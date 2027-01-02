"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "@/app/form-state";

interface Props {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  children?: ReactNode;
  quiet?: boolean;
  confirm?: string;
  danger?: boolean;
}

/** A form that reports what happened next to its button and keeps what was typed when it fails. */
export function ActionForm({ action, submit, children, quiet, confirm, danger }: Props) {
  const [state, run, pending] = useActionState(action, {});

  return (
    <form className="form" action={run} onSubmit={confirm ? (event) => { if (!window.confirm(confirm)) event.preventDefault(); } : undefined}>
      {children}

      <button
        type="submit"
        className={danger ? "button button--quiet user-delete-button" : quiet ? "button button--quiet" : "button"}
        disabled={pending}
      >
        {pending ? "Working…" : submit}
      </button>

      {state.error && (
        <p className="form__error" role="alert">
          {state.error}
        </p>
      )}

      {state.message && (
        <p className="form__done" role="status">
          {state.message}
          {state.secret && (
            <strong className="form__secret">{state.secret}</strong>
          )}
        </p>
      )}
    </form>
  );
}
