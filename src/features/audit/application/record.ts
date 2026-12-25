import type { Prisma, PrismaClient } from "@/generated/prisma/client";

export interface AuditEntry {
  actor: { userId: string | null; userName: string };
  action: string;
  subjectType: string;
  subjectId: string;
  siteId?: number;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}

/** Call inside the same transaction as the change, so neither happens without the other. */
export async function record(db: PrismaClient | Prisma.TransactionClient, { actor, ...entry }: AuditEntry) {
  await db.auditLog.create({ data: { actorId: actor.userId, actorName: actor.userName, ...entry } });
}
