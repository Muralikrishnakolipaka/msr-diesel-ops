import { createHash } from "node:crypto";

/** Everything an entry says. Changing any of it changes its link. */
export interface SealedEntry {
  id: bigint;
  at: Date;
  actorId: string | null;
  actorName: string;
  action: string;
  subjectType: string;
  subjectId: string;
  subjectName: string | null;
  siteId: number | null;
  address: string | null;
  device: string | null;
  before: unknown;
  after: unknown;
}

export const START = "0".repeat(64);

/** The same text for the same content, whatever order the database returns an object's keys in. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, v]) => `${JSON.stringify(key)}:${stable(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function linkOf(previous: string, e: SealedEntry): string {
  const content = [String(e.id), e.at.toISOString(), e.actorId, e.actorName, e.action, e.subjectType, e.subjectId, e.subjectName, e.siteId, e.address, e.device, e.before, e.after];
  return createHash("sha256").update(previous).update(stable(content)).digest("hex");
}

/** Short enough to write down, long enough that nobody can make another log that gives the same one. */
export const fingerprint = (hash: string) => hash.slice(0, 20).toUpperCase().replace(/(.{4})(?=.)/g, "$1-");
export const isFingerprint = (text: string) => /^[0-9A-F]{20}$/i.test(text.replace(/[\s-]/g, ""));
export const fingerprintStart = (text: string) => text.replace(/[\s-]/g, "").toLowerCase();
