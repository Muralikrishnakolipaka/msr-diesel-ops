import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";

const WINDOW_MINUTES = 15;
export const MAX_FAILURES = 5;

const FAILED = "sign_in.failed";

/** Failed attempts are counted from the activity log, so the limit survives restarts. */
export async function isLockedOut(db: PrismaClient, mobile: string, now = new Date()) {
  const since = new Date(now.getTime() - WINDOW_MINUTES * 60_000);
  const failures = await db.auditLog.count({ where: { action: FAILED, subjectId: mobile, at: { gte: since } } });
  return failures >= MAX_FAILURES;
}

export function recordFailedSignIn(db: PrismaClient, mobile: string) {
  return record(db, { actor: { userId: null, userName: "Not signed in" }, action: FAILED, subjectType: "mobile", subjectId: mobile });
}
