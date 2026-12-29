import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, coversPermissions, Refused, requirePermission } from "../domain/access";
import { ADMINISTRATOR, isPermission, SEEDED_ROLES, SITE_MANAGER } from "../domain/permissions";

export const roleInput = z.object({
  name: z.string().trim().min(2, "Enter a role name.").max(60),
  permissions: z.array(z.string().refine(isPermission, "Unknown permission.")),
});

export function listRoles(db: PrismaClient, actor: AccessScope) {
  if (!actor.permissions.has("role.manage") && !actor.permissions.has("user.manage")) throw new Refused();
  return db.role.findMany({ include: { permissions: true, _count: { select: { users: true } } }, orderBy: { id: "asc" } });
}

export async function saveRole(db: PrismaClient, actor: AccessScope, roleId: number | null, input: z.input<typeof roleInput>) {
  requirePermission(actor, "role.manage");
  const { name, permissions } = roleInput.parse(input);
  if (!coversPermissions(actor, permissions)) throw new Refused("You cannot give permissions you do not have.");

  await db.$transaction(async (tx) => {
    const existing = roleId ? await tx.role.findUniqueOrThrow({ where: { id: roleId }, include: { permissions: true } }) : null;
    const held = existing?.permissions.map((p) => p.permission) ?? [];
    if (existing?.name === ADMINISTRATOR) throw new Refused("The Administrator role always has everything.");
    if ((existing?.isSystem ? existing.name : name) === SITE_MANAGER && permissions.some((p) => !SEEDED_ROLES[SITE_MANAGER].some((allowed) => allowed === p))) {
      throw new Refused("A Site manager cannot have permissions beyond site entry and viewing.");
    }
    if (!coversPermissions(actor, held)) throw new Refused("This role has more access than you do.");

    const role = existing
      ? await tx.role.update({ where: { id: existing.id }, data: { name: existing.isSystem ? existing.name : name } })
      : await tx.role.create({ data: { name } });
    await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
    await tx.rolePermission.createMany({ data: permissions.map((permission) => ({ roleId: role.id, permission })) });
    // Access changed: everyone holding the role signs in again.
    await tx.session.deleteMany({ where: { user: { roleId: role.id }, userId: { not: actor.userId } } });
    await record(tx, {
      actor, action: existing ? "role.updated" : "role.created", subjectType: "role", subjectId: String(role.id),
      before: existing ? { name: existing.name, permissions: held } : undefined, after: { name: role.name, permissions },
    });
  });
}
