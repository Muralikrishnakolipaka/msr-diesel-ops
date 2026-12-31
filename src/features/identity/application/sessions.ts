import type { PrismaClient } from "@/generated/prisma/client";
import { extendedExpiry, type SessionTimes } from "../domain/session";

/** Counts this request as use of a remembered session. A session ended meanwhile stays ended. */
export async function keepSignedIn(db: PrismaClient, session: SessionTimes & { id: string }) {
  const expiresAt = extendedExpiry(session);
  if (expiresAt) await db.session.updateMany({ where: { id: session.id }, data: { expiresAt } });
}
