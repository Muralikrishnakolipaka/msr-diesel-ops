import { log } from "@/infrastructure/telemetry/log";
import { count } from "@/infrastructure/telemetry/metrics";

const DATABASE_AWAY = "The database is not reachable. Nothing was saved. Try again in a minute.";

/** Database failures a person can act on. https://www.prisma.io/docs/orm/reference/error-reference */
const KNOWN: Record<string, string> = {
  P2002: "That name or code is already in use.",
  P2003: "Other records still use this, so it cannot be removed.",
  P2025: "That record no longer exists. Reload the page.",
  P2034: "Someone else saved at the same moment. Try again.",
  P1001: DATABASE_AWAY,
  P1002: DATABASE_AWAY,
  P1008: DATABASE_AWAY,
  P1017: DATABASE_AWAY,
  P2024: DATABASE_AWAY,
  ECONNREFUSED: DATABASE_AWAY,
};

/** The sentence to show for a failure nobody planned for. */
export function unexpected(error: unknown): string {
  const { code, message, stack } = error as Error & { code?: string };
  if (code && Object.hasOwn(KNOWN, code)) return KNOWN[code];
  const reference = crypto.randomUUID().slice(0, 8);
  log("error", message ?? String(error), { reference, stack });
  count("msr.errors", { source: "action" });
  return `Something went wrong and your change may not have been saved. Give your administrator this reference: ${reference}`;
}
