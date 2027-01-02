import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pushKeys } from "./push-key";

describe("the alert key", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("gives the public half browsers need: 65 bytes, uncompressed", () => {
    vi.stubEnv("PUSH_PRIVATE_KEY", randomBytes(32).toString("base64url"));
    const bytes = Buffer.from(pushKeys()!.publicKey, "base64url");
    expect([bytes.length, bytes[0]]).toEqual([65, 4]);
  });

  it("turns alerts off, and nothing else, when it is missing or wrong", () => {
    for (const wrong of ["", "short", randomBytes(33).toString("base64url"), Buffer.alloc(32).toString("base64url")]) {
      vi.stubEnv("PUSH_PRIVATE_KEY", wrong);
      expect(pushKeys()).toBeNull();
    }
  });
});
