import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";

const WINDOW_MINUTES = 15;
export const MAX_FAILURES = 5;

const FAILED = "sign_in.failed";

export const MAX_ADDRESS_FAILURES = 20;
const FAILED_FROM = "sign_in.failed_from";

/** Failed attempts are counted from the activity log, so the limit survives restarts. */
export async function isLockedOut(db: PrismaClient, mobile: string, address?: string, now = new Date()) {
  const since = new Date(now.getTime() - WINDOW_MINUTES * 60_000);
  const count = (action: string, subjectId: string) => db.auditLog.count({ where: { action, subjectId, at: { gte: since } } });
  if ((await count(FAILED, mobile)) >= MAX_FAILURES) return true;
  return Boolean(address) && (await count(FAILED_FROM, address!)) >= MAX_ADDRESS_FAILURES;
}

const nobody = { userId: null, userName: "Not signed in" };

export async function recordFailedSignIn(db: PrismaClient, mobile: string, address?: string) {
  await record(db, { actor: nobody, action: FAILED, subjectType: "mobile", subjectId: mobile });
  if (address) await record(db, { actor: nobody, action: FAILED_FROM, subjectType: "address", subjectId: address.slice(0, 64) });
}

const WRONG_PASSWORD = "password.failed";

/** A stolen session must not be a way to guess the password it does not know. */
export async function tooManyWrongPasswords(db: PrismaClient, userId: string, now = new Date()) {
  const since = new Date(now.getTime() - WINDOW_MINUTES * 60_000);
  return (await db.auditLog.count({ where: { action: WRONG_PASSWORD, subjectId: userId, at: { gte: since } } })) >= MAX_FAILURES;
}

export async function recordWrongPassword(db: PrismaClient, actor: { userId: string; userName: string }) {
  await record(db, { actor, action: WRONG_PASSWORD, subjectType: "user", subjectId: actor.userId });
}
