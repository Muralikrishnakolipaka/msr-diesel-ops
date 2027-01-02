import { createECDH } from "node:crypto";

export interface PushKeys {
  publicKey: string;
  privateKey: string;
}

/**
 * The pair that proves alerts come from this server. Only the private half is kept. Null when it is missing or
 * unusable: alerts are then off, because a mistyped optional setting must not take the whole app down.
 */
export function pushKeys(): PushKeys | null {
  const bytes = Buffer.from(process.env.PUSH_PRIVATE_KEY ?? "", "base64url");
  if (bytes.length !== 32) return null;
  const curve = createECDH("prime256v1");
  try {
    curve.setPrivateKey(bytes);
  } catch {
    return null;
  }
  return { privateKey: bytes.toString("base64url"), publicKey: curve.getPublicKey("base64url") };
}
