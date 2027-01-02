import { createHash } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { isPushService } from "../domain/alert";

const key = (bytes: number) => z.string().regex(/^[\w-]+=*$/).refine((text) => Buffer.from(text, "base64url").length === bytes);
const deviceInput = z.object({
  endpoint: z.string().max(2000).refine(isPushService),
  keys: z.object({ p256dh: key(65), auth: key(16) }),
});
export type DeviceInput = z.input<typeof deviceInput>;

/** Sends this sign-in's alerts to this browser. Repeating it is harmless. */
export async function turnOnAlerts(db: PrismaClient, actor: AccessScope, sessionId: string, raw: DeviceInput) {
  requirePermission(actor, "payment.view");
  const input = deviceInput.safeParse(raw);
  if (!input.success) throw new Refused("This browser's notification service is not supported.");
  const { endpoint, keys } = input.data;
  const endpointHash = createHash("sha256").update(endpoint).digest("hex");
  const device = { endpoint, endpointHash, p256dh: keys.p256dh, auth: keys.auth };
  await db.$transaction(async (tx) => {
    if (!(await tx.session.findFirst({ where: { id: sessionId, userId: actor.userId }, select: { id: true } }))) throw new Refused();
    // The browser keeps its address when someone else signs in on it. The alerts follow the newest sign-in.
    await tx.pushDevice.deleteMany({ where: { endpointHash, sessionId: { not: sessionId } } });
    const known = await tx.pushDevice.findUnique({ where: { sessionId }, select: { sessionId: true } });
    await tx.pushDevice.upsert({ where: { sessionId }, create: { sessionId, ...device }, update: device });
    if (!known) await record(tx, { actor, action: "alerts.turned_on", subjectType: "user", subjectId: actor.userId });
  });
}

/** Needs no permission: it only ever ends the person's own alerts. */
export async function turnOffAlerts(db: PrismaClient, actor: AccessScope, sessionId: string) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.pushDevice.deleteMany({ where: { sessionId, session: { userId: actor.userId } } });
    if (count) await record(tx, { actor, action: "alerts.turned_off", subjectType: "user", subjectId: actor.userId });
  });
}
