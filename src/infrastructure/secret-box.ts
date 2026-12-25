// Storage credentials are kept in the database only as AES-256-GCM ciphertext; the key stays in the environment.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { requireEnv } from "./env";

function key() {
  const bytes = Buffer.from(requireEnv("BACKUP_SECRET_KEY"), "base64");
  if (bytes.length !== 32) throw new Error("BACKUP_SECRET_KEY must be 32 bytes, base64.");
  return bytes;
}

export function seal(value: object): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}

export function open<T>(sealed: string): T {
  const bytes = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")) as T;
}
