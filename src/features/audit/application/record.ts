import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { nameIn } from "../domain/describe";
import type { Origin } from "../domain/device";

export interface Actor {
  userId: string | null;
  userName: string;
  origin?: Origin;
}

export interface AuditEntry {
  actor: Actor;
  action: string;
  subjectType: string;
  subjectId: string;
  /** Needed only where neither side of the change holds a name. */
  subjectName?: string;
  siteId?: number;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
}

/** Call inside the same transaction as the change, so neither happens without the other. */
export async function record(db: PrismaClient | Prisma.TransactionClient, { actor, subjectName, ...entry }: AuditEntry) {
  const name = subjectName ?? nameIn(entry.after, entry.before) ?? (actor.userId === entry.subjectId ? actor.userName : null);
  await db.auditLog.create({
    data: {
      actorId: actor.userId, actorName: actor.userName, address: actor.origin?.address?.slice(0, 64), device: actor.origin?.device?.slice(0, 60),
      subjectName: name?.slice(0, 200), ...entry,
    },
  });
}
