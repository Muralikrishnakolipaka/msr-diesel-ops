import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Sign in" };

export default function SignIn() {
  return (
    <>
      <h1>Sign in</h1>
      <ActionForm action={signIn} submit="Sign in">
        <label>
          Mobile number
          <input name="mobile" type="tel" inputMode="numeric" autoComplete="username" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </ActionForm>
      <p className="hint">Forgot your password or changed phones? Ask your administrator to reset it.</p>
    </>
  );
}
