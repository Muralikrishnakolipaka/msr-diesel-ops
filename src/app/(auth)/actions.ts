"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAPIError } from "better-auth/api";
import { toDataURL } from "qrcode";
import { record } from "@/features/audit/application/record";
import { isLockedOut, recordFailedSignIn } from "@/features/identity/application/sign-in-limit";
import { normalizeMobile, PASSWORD_MIN_LENGTH } from "@/features/identity/domain/credentials";
import { auth } from "@/infrastructure/auth";
import { db } from "@/infrastructure/db";
import { checked, text, type FormState } from "../form-state";
import { currentUser } from "../session";

const WRONG_SIGN_IN = "That mobile number and password do not match an active account.";
const LOCKED = "Too many wrong attempts. Wait 15 minutes, or ask an administrator to reset your password.";

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const mobile = normalizeMobile(text(form, "mobile"));
  if (!mobile) return { error: "Enter your 10-digit mobile number." };
  if (await isLockedOut(db(), mobile)) return { error: LOCKED };

  let needsCode: boolean;
  try {
    const result = await auth().api.signInPhoneNumber({
      body: { phoneNumber: mobile, password: text(form, "password") },
      headers: await headers(),
    });
    needsCode = "twoFactorRedirect" in result;
  } catch (error) {
    if (!isAPIError(error)) throw error;
    await recordFailedSignIn(db(), mobile);
    return { error: WRONG_SIGN_IN };
  }
  redirect(needsCode ? "/two-step" : "/home");
}

export async function confirmCode(_: FormState, form: FormData): Promise<FormState> {
  const code = text(form, "code").replace(/\s/g, "");
  const body = { code, trustDevice: checked(form, "trust") };
  try {
    // Backup codes contain a dash or letters; authenticator codes are six digits.
    if (/^\d{6}$/.test(code)) await auth().api.verifyTOTP({ body, headers: await headers() });
    else await auth().api.verifyBackupCode({ body, headers: await headers() });
  } catch (error) {
    if (!isAPIError(error)) throw error;
    return { error: "That code was not accepted. Check the time on your phone, or sign in again." };
  }
  redirect("/home");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  const [currentPassword, newPassword] = [text(form, "current"), text(form, "new")];
  if (newPassword.length < PASSWORD_MIN_LENGTH) return { error: `Use at least ${PASSWORD_MIN_LENGTH} characters.` };
  if (newPassword === currentPassword) return { error: "Choose a password different from the current one." };
  if (newPassword !== text(form, "repeat")) return { error: "The two new passwords do not match." };

  try {
    await auth().api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true }, headers: await headers() });
  } catch (error) {
    if (!isAPIError(error)) throw error;
    return { error: "The current password was not accepted." };
  }
  const { userId, userName } = user.scope;
  await db().user.update({ where: { id: userId }, data: { mustChangePassword: false } });
  await record(db(), { actor: { userId, userName }, action: "user.password_changed", subjectType: "user", subjectId: userId });
  redirect(user.twoStepEnabled ? "/home" : "/set-up-two-step");
}

export interface SetUpState extends FormState {
  qr?: string;
  key?: string;
  backupCodes?: string[];
}

export async function startTwoStep(_: SetUpState, form: FormData): Promise<SetUpState> {
  const user = await currentUser();
  if (!user || user.mustChangePassword) redirect("/sign-in");
  // Replacing a working authenticator is an administrator's reset, not something a session can do alone.
  if (user.twoStepEnabled) redirect("/home");
  try {
    const setUp = await auth().api.enableTwoFactor({ body: { password: text(form, "password") }, headers: await headers() });
    if (!("totpURI" in setUp) || !setUp.totpURI) throw new Error("No authenticator address was returned.");
    return {
      qr: await toDataURL(setUp.totpURI, { margin: 1, width: 240 }),
      key: new URL(setUp.totpURI).searchParams.get("secret") ?? "",
      backupCodes: setUp.backupCodes,
    };
  } catch (error) {
    if (!isAPIError(error)) throw error;
    return { error: "That password was not accepted." };
  }
}

export async function finishTwoStep(_: FormState, form: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  try {
    await auth().api.verifyTOTP({ body: { code: text(form, "code").replace(/\s/g, "") }, headers: await headers() });
  } catch (error) {
    if (!isAPIError(error)) throw error;
    return { error: "That code was not accepted. Wait for the next one and try again." };
  }
  const { userId, userName } = user.scope;
  await record(db(), { actor: { userId, userName }, action: "user.two_step_set_up", subjectType: "user", subjectId: userId });
  redirect("/home");
}

export async function signOut() {
  await auth().api.signOut({ headers: await headers() });
  redirect("/sign-in");
}
