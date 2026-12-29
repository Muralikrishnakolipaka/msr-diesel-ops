import type { PrismaClient } from "@/generated/prisma/client";
import type { AccessScope } from "../domain/access";
import { isPermission, SEEDED_ROLES, SITE_MANAGER } from "../domain/permissions";

/** The scope and sign-in state of a user, or null if they may not act at all. */
export async function loadActor(db: PrismaClient, userId: string) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { role: { include: { permissions: true } }, sites: true } });
  if (!user?.active) return null;
  const siteManager = user.role.name === SITE_MANAGER;
  const scope: AccessScope = {
    userId: user.id,
    userName: user.name,
    roleName: user.role.name,
    permissions: new Set(user.role.permissions.map((p) => p.permission).filter(isPermission)
      .filter((p) => !siteManager || SEEDED_ROLES[SITE_MANAGER].includes(p))),
    // Legacy all-sites assignments must fail closed for site managers.
    sites: user.allSites && !siteManager ? "all" : user.sites.map((s) => s.siteId),
  };
  return { scope, roleName: user.role.name, mustChangePassword: user.mustChangePassword, twoStepEnabled: user.twoFactorEnabled, twoStepDueAt: user.twoStepDueAt };
}
