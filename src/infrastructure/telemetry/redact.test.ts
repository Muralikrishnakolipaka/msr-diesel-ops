import { describe, expect, it } from "vitest";
import { redact } from "./redact";

describe("redact", () => {
  it("removes query strings from addresses and paths", () => {
    expect(redact("GET /backups/drive/callback?code=abc&state=xyz failed")).toBe("GET /backups/drive/callback failed");
    expect(redact("https://example.com/token?key=s3cret")).toBe("https://example.com/token");
  });

  it("removes mobile numbers, with or without the country code", () => {
    expect(redact("No user +919000000009 or 9000000009")).toBe("No user [number] or [number]");
    expect(redact("/reset-9000000009")).toBe("/reset-[number]");
  });

  it("leaves ids and ordinary figures alone", () => {
    expect(redact("Backup cm9000000009abc took 1200 ms")).toBe("Backup cm9000000009abc took 1200 ms");
  });
});
