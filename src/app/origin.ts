import { headers } from "next/headers";
import { deviceName, type Origin } from "@/features/audit/domain/device";

/** The address is set by nginx in production, which discards whatever the browser sent. */
export async function requestOrigin(): Promise<Origin> {
  const sent = await headers();
  return { address: sent.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || undefined, device: deviceName(sent.get("user-agent")) };
}
