/** When supervisors may enter, and where they were when they did. */
import { z } from "zod";

/** The time of day at the sites, as HH:MM. */
export const timeNow = (now = new Date()) =>
  now.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Both ends included. A window that ends before it starts runs over midnight; empty ends mean no limit. */
export function windowOpen(now: string, from: string, to: string) {
  if (!from || !to) return true;
  return from <= to ? now >= from && now <= to : now >= from || now <= to;
}

export const placeInput = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** Metres. */
  accuracy: z.number().min(0).max(10_000_000).transform(Math.round),
});
export type Place = z.input<typeof placeInput>;
