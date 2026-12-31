"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAPIError } from "better-auth/api";
import { toDataURL } from "qrcode";
import { record } from "@/features/audit/application/record";
import { isLockedOut, recordFailedSignIn, recordWrongPassword, tooManyWrongPasswords } from "@/features/identity/application/sign-in-limit";
import * as twoStep from "@/features/identity/application/two-step";
import { signOutOwnDevices } from "@/features/identity/application/users";
import { canSkipTwoStep, twoStepRequiredNow } from "@/features/identity/domain/two-step";
import { normalizeMobile, PASSWORD_MIN_LENGTH } from "@/features/identity/domain/credentials";
import { auth } from "@/infrastructure/auth";
import { db } from "@/infrastructure/db";
import { count } from "@/infrastructure/telemetry/metrics";
import { checked, text, type FormState } from "../form-state";
import { currentUser } from "../session";

const WRONG_SIGN_IN = "That mobile number and password do not match an active account.";
const LOCKED = "Too many wrong attempts. Wait 15 minutes, or ask an administrator to reset your password.";

const TOO_MANY_PASSWORDS = "Too many wrong passwords. Wait 15 minutes, then try again.";

/** Set by nginx in production, which discards whatever the browser sent. */
async function clientAddress() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || undefined;
}

const signIns = (result: "succeeded" | "failed" | "locked") => count("msr.sign_in", { result });

const signedIn = (user: { id: string; name: string }) => (
  signIns("succeeded"),
  record(db(), { actor: { userId: user.id, userName: user.name }, action: "sign_in.succeeded", subjectType: "user", subjectId: user.id })
);

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const mobile = normalizeMobile(text(form, "mobile"));
  if (!mobile) return { error: "Enter your 10-digit mobile number." };
  const address = await clientAddress();
  if (await isLockedOut(db(), mobile, address)) {
    signIns("locked");
    return { error: LOCKED };
  }

  let needsCode: boolean;
  try {
    const result = await auth().api.signInPhoneNumber({
      body: { phoneNumber: mobile, password: text(form, "password"), rememberMe: checked(form, "remember") },
      headers: await headers(),
    });
    needsCode = "twoFactorRedirect" in result;
    if (!needsCode && "user" in result) await signedIn(result.user);
  } catch (error) {
    if (!isAPIError(error)) throw error;
    await recordFailedSignIn(db(), mobile, address);
    signIns("failed");
    return { error: WRONG_SIGN_IN };
  }
  redirect(needsCode ? "/two-step" : "/home");
}

export async function confirmCode(_: FormState, form: FormData): Promise<FormState> {
  const code = text(form, "code").replace(/\s/g, "");
  const body = { code, trustDevice: checked(form, "trust") };
  try {
    // Backup codes contain a dash or letters; authenticator codes are six digits.
    const result = /^\d{6}$/.test(code)
      ? await auth().api.verifyTOTP({ body, headers: await headers() })
      : await auth().api.verifyBackupCode({ body, headers: await headers() });
    if (result.user) await signedIn(result.user);
  } catch (error) {
    if (!isAPIError(error)) throw error;
    // Better Auth locks an account after repeated wrong codes, and says so with 429.
    if (error.statusCode === 429) {
      signIns("locked");
      return { error: LOCKED };
    }
    signIns("failed");
    const nobody = { userId: null, userName: "Not signed in" };
    await record(db(), { actor: nobody, action: "sign_in.code_failed", subjectType: "address", subjectId: (await clientAddress()) ?? "unknown" });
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

  const { userId, userName } = user.scope;
  if (await tooManyWrongPasswords(db(), userId)) return { error: TOO_MANY_PASSWORDS };
  try {
    await auth().api.changePassword({ body: { currentPassword, newPassword, revokeOtherSessions: true }, headers: await headers() });
  } catch (error) {
    if (!isAPIError(error)) throw error;
    await recordWrongPassword(db(), { userId, userName });
    return { error: "The current password was not accepted." };
  }
  await db().user.update({ where: { id: userId }, data: { mustChangePassword: false } });
  await record(db(), { actor: { userId, userName }, action: "user.password_changed", subjectType: "user", subjectId: userId });
  redirect(twoStepRequiredNow(user) ? "/set-up-two-step" : "/home");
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
  if (await tooManyWrongPasswords(db(), user.scope.userId)) return { error: TOO_MANY_PASSWORDS };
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
    await recordWrongPassword(db(), { userId: user.scope.userId, userName: user.scope.userName });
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
  // Set-up spends the one-time skip, so a later reset cannot be put off.
  await db().user.updateMany({ where: { id: userId, twoStepDueAt: null }, data: { twoStepDueAt: new Date() } });
  await record(db(), { actor: { userId, userName }, action: "user.two_step_set_up", subjectType: "user", subjectId: userId });
  redirect("/home");
}

export async function skipTwoStep() {
  const user = await currentUser();
  if (!user || user.mustChangePassword) redirect("/sign-in");
  // A second press, or a stale page, changes nothing.
  if (canSkipTwoStep(user)) await twoStep.skipTwoStep(db(), user.scope);
  redirect("/home");
}

/** For a lost phone: this device is signed out too, so whoever holds any of them must sign in again. */
export async function signOutEverywhere() {
  const user = await currentUser();
  if (user) await signOutOwnDevices(db(), user.scope);
  await signOut();
}

export async function signOut() {
  await auth().api.signOut({ headers: await headers() });
  redirect("/sign-in");
}
