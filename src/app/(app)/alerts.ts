"use server";

import { type DeviceInput, turnOffAlerts, turnOnAlerts } from "@/features/alerts/application/devices";
import { db } from "@/infrastructure/db";
import { attempt } from "../form-state";
import { currentSessionId, requireUser } from "../session";

export async function startAlerts(device: DeviceInput) {
  return attempt(async () => {
    await turnOnAlerts(db(), (await requireUser()).scope, await currentSessionId(), device);
    return {};
  });
}

export async function stopAlerts() {
  return attempt(async () => {
    await turnOffAlerts(db(), (await requireUser()).scope, await currentSessionId());
    return {};
  });
}
