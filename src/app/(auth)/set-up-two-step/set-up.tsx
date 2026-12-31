"use client";

/* eslint-disable @next/next/no-img-element -- the QR code is a data URL made for this one view */
import { useActionState } from "react";
import { ActionForm } from "@/components/app/action-form";
import { PasswordInput } from "@/components/app/password-input";
import { finishTwoStep, startTwoStep, type SetUpState } from "../actions";

export function SetUp() {
  const [state, start, pending] = useActionState<SetUpState, FormData>(startTwoStep, {});

  if (!state.qr) {
    return (
      <form action={start} className="form">
        <p>You will need an authenticator app on your phone, such as Google Authenticator or Microsoft Authenticator.</p>
        <label>
          Your password
          <PasswordInput name="password" autoComplete="current-password" required />
        </label>
        <button className="button" disabled={pending}>Show the code to scan</button>
        {state.error && <p className="form__error" role="alert">{state.error}</p>}
      </form>
    );
  }
  return (
    <>
      <p>Scan this with your authenticator app.</p>
      <img src={state.qr} alt="QR code for your authenticator app" width={240} height={240} className="qr" />
      <p className="hint">
        Cannot scan? Type this key into the app: <code data-testid="totp-key">{state.key}</code>
      </p>
      <h2>Write down your backup codes</h2>
      <p>Each works once if you lose your phone. They are not shown again.</p>
      <ul className="codes">
        {state.backupCodes?.map((code) => <li key={code}><code>{code}</code></li>)}
      </ul>
      <ActionForm action={finishTwoStep} submit="Finish">
        <label>
          6-digit code from the app
          <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required />
        </label>
      </ActionForm>
    </>
  );
}
