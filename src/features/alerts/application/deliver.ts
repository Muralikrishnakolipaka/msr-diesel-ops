import type { PrismaClient } from "@/generated/prisma/client";
import { loadActor } from "@/features/identity/application/actor";
import { alertTallies } from "@/features/payments/application/payments";
import { type Alert, approvalAlert, decisionAlert, type Delivery } from "../domain/alert";

export interface Device {
  endpoint: string;
  p256dh: string;
  auth: string;
}
export type Send = (device: Device, alert: Alert) => Promise<Delivery>;

const RETRY_MS = 60_000;
const GIVE_UP_MS = 60 * 60_000;
const AT_ONCE = 500;

/**
 * Sends what is due, one alert per person however many payments were submitted together. Payments never wait for
 * this: they only leave a row behind. Returns the outcome for each device.
 */
export async function deliverDue(db: PrismaClient, send: Send, now = new Date()): Promise<Delivery[]> {
  const due = await db.paymentNotification.findMany({
    where: { alertDueAt: { lte: now } },
    select: { id: true, recipientId: true, createdAt: true },
    orderBy: { alertDueAt: "asc" },
    take: AT_ONCE,
  });
  const outcomes: Delivery[] = [];
  for (const [recipientId, rows] of Map.groupBy(due, (row) => row.recipientId)) {
    const results = await deliverTo(db, send, recipientId, rows.map((row) => row.id), now);
    outcomes.push(...results);
    // Trying again after one device has it would repeat the alert there.
    const retry = results.includes("later") && !results.includes("sent");
    const fresh = rows.filter((row) => retry && now.getTime() - row.createdAt.getTime() < GIVE_UP_MS).map((row) => row.id);
    const finished = rows.map((row) => row.id).filter((id) => !fresh.includes(id));
    if (fresh.length) await db.paymentNotification.updateMany({ where: { id: { in: fresh } }, data: { alertDueAt: new Date(now.getTime() + RETRY_MS) } });
    if (finished.length) await db.paymentNotification.updateMany({ where: { id: { in: finished } }, data: { alertDueAt: null } });
  }
  return outcomes;
}

async function deliverTo(db: PrismaClient, send: Send, recipientId: string, ids: bigint[], now: Date): Promise<Delivery[]> {
  const devices = await db.pushDevice.findMany({ where: { session: { userId: recipientId, expiresAt: { gt: now } } } });
  if (!devices.length) return [];
  // Read again at the moment of sending: access may have changed, or the payment may already be dealt with.
  const actor = await loadActor(db, recipientId);
  if (!actor?.scope.permissions.has("payment.view")) return [];
  const { waiting, reviewed } = await alertTallies(db, actor.scope, ids);
  const alerts = [approvalAlert(waiting), decisionAlert(reviewed)].filter((alert) => alert !== null);

  const outcomes = await Promise.all(devices.map(async (device) => {
    const results: Delivery[] = [];
    for (const alert of alerts) results.push(await send(device, alert));
    if (results.includes("gone")) await db.pushDevice.deleteMany({ where: { sessionId: device.sessionId, endpointHash: device.endpointHash } });
    return results;
  }));
  return outcomes.flat();
}
