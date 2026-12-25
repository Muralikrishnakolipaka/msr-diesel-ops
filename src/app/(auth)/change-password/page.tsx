import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/app/action-form";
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
        <label>
          Current password
          <input name="current" type="password" autoComplete="current-password" required />
        </label>
        <label>
          New password
          <input name="new" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required aria-describedby="rule" />
        </label>
        <p id="rule" className="hint">At least {PASSWORD_MIN_LENGTH} characters.</p>
        <label>
          New password again
          <input name="repeat" type="password" autoComplete="new-password" required />
        </label>
      </ActionForm>
    </>
  );
}
