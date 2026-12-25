import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { Refused } from "../domain/access";
import { TWO_STEP_GRACE_DAYS } from "../domain/two-step";

/** The one-time choice to set up the second step later. */
export async function skipTwoStep(db: PrismaClient, actor: { userId: string; userName: string }, now = new Date()) {
  const due = new Date(now.getTime() + TWO_STEP_GRACE_DAYS * 86_400_000);
  await db.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: actor.userId, twoStepDueAt: null, twoFactorEnabled: false },
      data: { twoStepDueAt: due },
    });
    if (!count) throw new Refused("Two-step sign-in can be put off only once. Set it up to continue.");
    await record(tx, { actor, action: "user.two_step_skipped", subjectType: "user", subjectId: actor.userId, after: { until: due.toISOString() } });
  });
}
