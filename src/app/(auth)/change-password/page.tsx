import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/app/action-form";
import { PasswordInput } from "@/components/app/password-input";
import { PASSWORD_MIN_LENGTH } from "@/features/identity/domain/credentials";
import { currentUser } from "../../session";
import { changePassword } from "../actions";

export const metadata: Metadata = { title: "Change password" };

export default async function ChangePassword() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  return (
    <>
      <h1>{user.mustChangePassword ? "Choose your own password" : "Change password"}</h1>
      <ActionForm action={changePassword} submit="Save password">
        {/* Tells a password manager which saved sign-in to update: the ten digits people type. */}
        <input type="text" name="username" autoComplete="username" defaultValue={user.mobile?.slice(-10)} readOnly hidden />
        <label>
          Current password
          <PasswordInput name="current" autoComplete="current-password" required />
        </label>
        <label>
          New password
          <PasswordInput name="new" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required aria-describedby="rule" />
        </label>
        <p id="rule" className="hint">At least {PASSWORD_MIN_LENGTH} characters.</p>
        <label>
          New password again
          <PasswordInput name="repeat" autoComplete="new-password" required />
        </label>
      </ActionForm>
    </>
  );
}
