import { describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";
import manifest from "@/app/manifest";
import { getSettings } from "@/features/settings/application/settings";
import { COMPANY_NAME, COMPANY_SUBTITLE, displayCompanyName } from "@/features/settings/domain/branding";
import { DEFAULTS } from "@/features/settings/domain/settings";

describe("MSR AMG branding", () => {
  it("uses the exact company name and subtitle", () => {
    expect(COMPANY_NAME).toBe("M.S.R Projects & Minerals");
    expect(COMPANY_SUBTITLE).toBe("Asset Management Group");
    expect(DEFAULTS.companyName).toBe(COMPANY_NAME);
  });
  it("shows the new company name for legacy defaults without changing custom names", () => {
    for (const legacy of ["M.S.R. Projects & Minerals", "MSR Diesel Ops", "MSR Diesel Operations"]) {
      expect(displayCompanyName(legacy)).toBe(COMPANY_NAME);
    }
    expect(displayCompanyName("Custom company")).toBe("Custom company");
  });
  it("reads legacy stored settings with new branding and retains all operational settings", async () => {
    const stored = { ...DEFAULTS, companyName: "M.S.R. Projects & Minerals", lockDays: 7 };
    const findUnique = vi.fn().mockResolvedValue(stored);
    const db = { appSetting: { findUnique } } as unknown as PrismaClient;
    expect(await getSettings(db)).toEqual({ ...stored, companyName: COMPANY_NAME });
    expect(stored.companyName).toBe("M.S.R. Projects & Minerals");
    expect(findUnique).toHaveBeenCalledOnce();
  });
  it("defines the exact desktop and mobile install names without creating another app identity", () => {
    expect(manifest()).toMatchObject({
      id: "/", name: "M.S.R AMG", short_name: "M.S.R AMG", start_url: "/home", scope: "/", display: "standalone",
      icons: expect.arrayContaining([expect.objectContaining({ src: "/images/app-icon-192.png" }), expect.objectContaining({ src: "/images/app-icon-512.png" })]),
    });
  });
});
