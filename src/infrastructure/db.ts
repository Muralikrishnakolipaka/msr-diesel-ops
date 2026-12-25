import { connect } from "./connect";
import { requireEnv } from "./env";

const globalForDb = globalThis as unknown as { db?: ReturnType<typeof connect> };

/** One pool per process, also across development reloads. Created on first use so builds need no database. */
export function db() {
  return (globalForDb.db ??= connect(requireEnv("DATABASE_URL")));
}
