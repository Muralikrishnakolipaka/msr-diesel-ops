import { lookup } from "node:dns/promises";
import { isPrivateAddress } from "@/features/backup/domain/address";

/** HTTPS to a public host only. The exception exists for tests and local drills, never production. */
export async function assertSafeEndpoint(endpoint: string) {
  if (process.env.BACKUP_ALLOW_LOCAL_STORAGE === "yes") return;
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("The storage address must start with https://.");
  const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw new Error("The storage address must be a public one.");
}
