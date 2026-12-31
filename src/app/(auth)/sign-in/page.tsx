import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/app/action-form";
import { InstallApp } from "@/components/app/install-app";
import { PasswordInput } from "@/components/app/password-input";
import { currentUser } from "../../session";
import { signIn } from "../actions";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn() {
  if (await currentUser()) redirect("/home");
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
          <PasswordInput name="password" autoComplete="current-password" required />
        </label>
        <label className="check">
          <input name="remember" type="checkbox" aria-describedby="remember-rule" />
          Keep me signed in on this device
        </label>
        <p id="remember-rule" className="hint">Lasts until 7 days without use. Leave it off on a shared device.</p>
      </ActionForm>
      <p className="hint">Forgot your password or changed phones? Ask your administrator to reset it.</p>
      <InstallApp />
    </>
  );
}
