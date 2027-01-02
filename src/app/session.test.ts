import { describe, it, expect, vi } from "vitest";
const { actor, redirect, getSession } = vi.hoisted(() => ({
  actor: vi.fn(), redirect: vi.fn((path: string) => { throw new Error(path); }), getSession: vi.fn(),
}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/features/identity/application/actor", () => ({ loadActor: actor }));
vi.mock("@/features/identity/application/sessions", () => ({ keepSignedIn: vi.fn() }));
vi.mock("@/infrastructure/db", () => ({db: () => ({})}));
vi.mock("@/infrastructure/auth", () => ({auth: () => ({api:{getSession}})}));
import { requireUser } from "./session";

describe("optional two-step setup", () => {
  it("does not require setup for new accounts or accounts whose legacy deadline has passed", async () => {
    getSession.mockResolvedValue({user:{id:"pay"},session:{id:"session"}});
    for (const twoStepDueAt of [null, new Date("2026-01-01")]) {
      const user = {scope:{userId:"pay"},mustChangePassword:false,twoStepEnabled:false,twoStepDueAt};
      actor.mockResolvedValue(user);
      expect(await requireUser()).toBe(user);
    }
    expect(redirect).not.toHaveBeenCalled();
  });
  it("still requires changing a temporary password and rejects deleted or signed-out users",async () => {
    getSession.mockResolvedValue({user:{id:"pay"},session:{id:"session"}});
    actor.mockResolvedValue({scope:{userId:"pay"},mustChangePassword:true});
    await expect(requireUser()).rejects.toThrow("/change-password");
    actor.mockResolvedValue(null);
    await expect(requireUser()).rejects.toThrow("/sign-in");
  });
});
