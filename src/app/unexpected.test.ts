import { describe, expect, it, vi } from "vitest";
import { log } from "@/infrastructure/telemetry/log";
import { unexpected } from "./unexpected";

vi.mock("@/infrastructure/telemetry/log", () => ({ log: vi.fn() }));

const failure = (code?: string) => Object.assign(new Error("boom"), code ? { code } : {});

describe("unexpected", () => {
  it("explains database failures a person can act on", () => {
    expect(unexpected(failure("P2025"))).toMatch("no longer exists");
    expect(unexpected(failure("ECONNREFUSED"))).toMatch("not reachable");
  });

  it("gives any other failure a reference that is also in the log", () => {
    const sentence = unexpected(failure("constructor"));
    const reference = vi.mocked(log).mock.lastCall![2]!.reference as string;
    expect(sentence).toContain(reference);
    expect(sentence).not.toContain("boom");
  });
});
