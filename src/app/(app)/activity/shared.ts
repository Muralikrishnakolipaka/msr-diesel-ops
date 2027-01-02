import type { ActivityFilter } from "@/features/audit/application/log";

export const when = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium" });

/** The screen and the download read the address the same way. */
export function filterFrom(get: (name: string) => string | undefined): ActivityFilter {
  return {
    from: get("from"), to: get("to"), actorId: get("person"), action: get("action"), search: get("q"),
    siteId: Number(get("site")) || undefined, page: Number(get("page")) || 1,
  };
}
