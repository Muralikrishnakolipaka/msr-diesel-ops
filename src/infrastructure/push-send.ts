// By name: version 4 has no default export, though its published types still show one.
import { sendNotification } from "web-push";
import type { Send } from "@/features/alerts/application/deliver";
import { deliveryOf, isPushService } from "@/features/alerts/domain/alert";
import type { PushKeys } from "./push-key";
import { log } from "./telemetry/log";

// An approval is still worth knowing about the next morning, not the next week.
const KEEP_SECONDS = 24 * 60 * 60;

/** Push services want an address for whoever runs the sender; Apple refuses one without HTTPS. */
const contact = () => (process.env.BETTER_AUTH_URL?.startsWith("https://") ? process.env.BETTER_AUTH_URL : "https://localhost");

export const pushSender = (keys: PushKeys): Send => async ({ endpoint, p256dh, auth }, alert) => {
  if (!isPushService(endpoint)) return "gone";
  try {
    const { statusCode } = await sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(alert), {
      vapidDetails: { subject: contact(), ...keys },
      TTL: KEEP_SECONDS,
      urgency: "high",
      topic: alert.tag,
      timeout: 10_000,
    });
    return deliveryOf(statusCode);
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    const outcome = deliveryOf(status);
    // The address is a secret: anyone holding it could be told apart as this person's phone. Log only whose service.
    if (outcome !== "gone") log("error", `Alert ${outcome}: ${new URL(endpoint).hostname} answered ${status ?? "nothing"}.`);
    return outcome;
  }
};
