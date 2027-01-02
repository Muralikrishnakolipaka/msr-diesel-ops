import type { PrismaClient } from "@/generated/prisma/client";
import type { AccessScope } from "../domain/access";
import { effectivePermissions } from "../domain/permissions";
import { hasSiteAssignment } from "../domain/site-assignment";

/** The scope and sign-in state of a user, or null if they may not act at all. */
export async function loadActor(db: PrismaClient, userId: string) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { role: { include: { permissions: true } }, sites: true } });
  if (!user?.active || user.deletedAt || !hasSiteAssignment(user.allSites, user.sites)) return null;
  const scope: AccessScope = {
    userId: user.id,
    userName: user.name,
    roleName: user.role.name,
    permissions: new Set(effectivePermissions(user.role.name, user.role.permissions.map((p) => p.permission))),
    sites: user.allSites ? "all" : user.sites.map((s) => s.siteId),
  };
  return { scope, mobile: user.phoneNumber, roleName: user.role.name, mustChangePassword: user.mustChangePassword, twoStepEnabled: user.twoFactorEnabled, twoStepDueAt: user.twoStepDueAt };
}
