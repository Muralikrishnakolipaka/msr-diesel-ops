import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, coversPermissions, coversSites, Refused, requirePermission } from "../domain/access";
import { normalizeMobile, placeholderEmail, temporaryPassword } from "../domain/credentials";
import { ADMINISTRATOR, effectivePermissions } from "../domain/permissions";
import { hasSiteAssignment, SITE_REQUIRED } from "../domain/site-assignment";

const assignment = z.object({
  name: z.string().trim().min(2, "Enter the person's name.").max(80),
  roleId: z.coerce.number().int().positive("Choose a role."),
  allSites: z.boolean(),
  siteIds: z.array(z.coerce.number().int().positive()),
});
export const newUserInput = assignment.extend({
  mobile: z.string().transform((value, ctx) => {
    const mobile = normalizeMobile(value);
    if (!mobile) ctx.addIssue({ code: "custom", message: "Enter a 10-digit mobile number." });
    return mobile ?? "";
  }),
});
export type Assignment = z.input<typeof assignment>;

const withAccess = { role: { include: { permissions: true } }, sites: true } satisfies Prisma.UserInclude;
type UserWithAccess = Prisma.UserGetPayload<{ include: typeof withAccess }>;

const sitesOf = (user: UserWithAccess) => (user.allSites ? "all" : user.sites.map((s) => s.siteId));

/** A person can be managed only by someone who holds at least what they hold. */
const canManage = (actor: AccessScope, user: UserWithAccess) =>
  (actor.sites === "all" || hasSiteAssignment(user.allSites, user.sites)) &&
  coversPermissions(actor, effectivePermissions(user.role.name, user.role.permissions.map((p) => p.permission))) && coversSites(actor, sitesOf(user));

export async function listUsers(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "user.manage");
  const users = await db.user.findMany({ where: { deletedAt: null }, include: {
    ...withAccess,
    accounts: { where: { providerId: "credential", password: { not: null } }, select: { id: true } },
  }, orderBy: { name: "asc" } });
  return users.filter((user) => canManage(actor, user));
}

/** Removed identities are visible only to authorized administrators, separately from active accounts. */
export async function listArchivedUsers(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "user.manage");
  if (actor.roleName !== ADMINISTRATOR) throw new Refused();
  const users = await db.user.findMany({ where: { deletedAt: { not: null } }, include: withAccess, orderBy: { name: "asc" } });
  return users.filter((user) => canManage(actor, user));
}

async function manageable(db: Prisma.TransactionClient, actor: AccessScope, userId: string, archived = false) {
  requirePermission(actor, "user.manage");
  // Serialize account changes so a concurrent edit cannot reactivate or restore a deleted account.
  await db.$queryRaw`SELECT id FROM \`user\` WHERE id = ${userId} FOR UPDATE`;
  const user = await db.user.findUnique({ where: { id: userId }, include: withAccess });
  if (!user || Boolean(user.deletedAt) !== archived || !canManage(actor, user)) throw new Refused();
  return user;
}

async function checkAssignment(tx: Prisma.TransactionClient, actor: AccessScope, input: Pick<Assignment, "allSites"> & { roleId: number; siteIds: number[] }) {
  const role = await tx.role.findUnique({ where: { id: input.roleId }, include: { permissions: true } });
  if (!role) throw new Refused("That role no longer exists.");
  if (!coversPermissions(actor, effectivePermissions(role.name, role.permissions.map((p) => p.permission)))) {
    throw new Refused("You cannot give a role with more access than your own.");
  }
  if (!coversSites(actor, input.allSites ? "all" : input.siteIds)) throw new Refused("You can only give access to your own sites.");
  requireSiteAssignment(input.allSites, input.siteIds);
  if (!input.allSites && await tx.site.count({ where: { id: { in: input.siteIds } } }) !== new Set(input.siteIds).size) {
    throw new Refused("One or more selected sites no longer exist. Reload and select the sites again.");
  }
  return role;
}

/** Losing the last active administrator would lock everyone out of administration. */
async function keepAnAdministrator(tx: Prisma.TransactionClient, leaving: UserWithAccess) {
  if (leaving.role.name !== ADMINISTRATOR || !leaving.active) return;
  // Lock the role row so two administrators cannot remove each other at the same moment.
  await tx.$queryRaw`SELECT id FROM role WHERE name = ${ADMINISTRATOR} FOR UPDATE`;
  const others = await tx.$queryRaw<{ id: string }[]>`
    SELECT u.id FROM \`user\` u JOIN role r ON r.id = u.roleId
    WHERE r.name = ${ADMINISTRATOR} AND u.active = TRUE AND u.deletedAt IS NULL AND u.id <> ${leaving.id}
    AND (u.allSites = TRUE OR EXISTS (SELECT 1 FROM user_site us WHERE us.userId = u.id))
    FOR UPDATE`;
  if (others.length === 0) throw new Refused("This is the only active administrator. Add another one first.");
}

/** Ends every session and forgets every trusted phone. */
async function signOutEverywhere(tx: Prisma.TransactionClient, userId: string) {
  await tx.session.deleteMany({ where: { userId } });
  await tx.verification.deleteMany({ where: { value: userId } });
}

/** Needs no permission: it only ever ends the person's own sessions. */
export async function signOutOwnDevices(db: PrismaClient, actor: AccessScope) {
  await db.$transaction(async (tx) => {
    await signOutEverywhere(tx, actor.userId);
    await record(tx, { actor, action: "user.signed_out_everywhere", subjectType: "user", subjectId: actor.userId });
  });
}

const newPassword = () => temporaryPassword((length) => randomBytes(length));

function requireSiteAssignment(allSites: boolean, siteIds: readonly unknown[]) {
  if (!hasSiteAssignment(allSites, siteIds)) throw new Refused(SITE_REQUIRED);
}

function duplicateAccount(actor: AccessScope, user: UserWithAccess): never {
  if (!canManage(actor, user)) throw new Refused("That mobile number already has an account. Contact an administrator.");
  if (user.deletedAt) {
    throw new Refused(actor.roleName === ADMINISTRATOR
      ? "That mobile number belongs to a deleted account. Check Deleted users below; restore only if this is the same person."
      : "That mobile number already has an account. Contact an administrator.");
  }
  if (!hasSiteAssignment(user.allSites, user.sites)) {
    throw new Refused("An existing user needs a site assignment. Open that user below, select sites and save changes.");
  }
  throw new Refused("That mobile number already has an account. Open the existing user below to manage it.");
}

export async function createUser(db: PrismaClient, actor: AccessScope, input: z.input<typeof newUserInput>) {
  requirePermission(actor, "user.manage");
  const { mobile, siteIds: requestedSites, ...data } = newUserInput.parse(input);
  const siteIds = [...new Set(requestedSites)];
  // Reject omissions before allocating a password or beginning any database writes.
  requireSiteAssignment(data.allSites, siteIds);
  const password = newPassword();
  const hash = await hashPassword(password);
  const id = randomUUID();

  try {
    await db.$transaction(async (tx) => {
      const role = await checkAssignment(tx, actor, { ...data, siteIds });
      const existing = await tx.user.findUnique({ where: { phoneNumber: mobile }, include: withAccess });
      if (existing) duplicateAccount(actor, existing);
      await tx.user.create({
        data: { id, ...data, phoneNumber: mobile, email: placeholderEmail(mobile), sites: { create: data.allSites ? [] : siteIds.map((siteId) => ({ siteId })) } },
      });
      await tx.account.create({ data: { id: randomUUID(), userId: id, accountId: id, providerId: "credential", password: hash } });
      await record(tx, { actor, action: "user.created", subjectType: "user", subjectId: id, after: { name: data.name, mobile, role: role.name, sites: data.allSites ? "all" : siteIds } });
    });
  } catch (error) {
    // The unique index wins if two administrators create the same number simultaneously.
    if ((error as { code?: string })?.code === "P2002") {
      const existing = await db.user.findUnique({ where: { phoneNumber: mobile }, include: withAccess });
      if (existing) duplicateAccount(actor, existing);
    }
    throw error;
  }
  return { id, password };
}

export async function updateUser(db: PrismaClient, actor: AccessScope, userId: string, input: Assignment) {
  const { siteIds: requestedSites, ...data } = assignment.parse(input);
  const siteIds = [...new Set(requestedSites)];
  requireSiteAssignment(data.allSites, siteIds);
  await db.$transaction(async (tx) => {
    const user = await manageable(tx, actor, userId);
    const role = await checkAssignment(tx, actor, { ...data, siteIds });
    if (role.name !== ADMINISTRATOR) await keepAnAdministrator(tx, user);
    await tx.userSite.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { ...data, sites: { create: data.allSites ? [] : siteIds.map((siteId) => ({ siteId })) } } });
    if (role.id !== user.roleId || !hasSiteAssignment(user.allSites, user.sites)) await signOutEverywhere(tx, userId);
    await record(tx, {
      actor, action: "user.updated", subjectType: "user", subjectId: userId,
      before: { name: user.name, role: user.role.name, sites: sitesOf(user) },
      after: { name: data.name, role: role.name, sites: data.allSites ? "all" : siteIds },
    });
  });
}

export async function resetPassword(db: PrismaClient, actor: AccessScope, userId: string) {
  const password = newPassword();
  const hash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const user = await manageable(tx, actor, userId);
    requireSiteAssignment(user.allSites, user.sites);
    const updated = await tx.account.updateMany({ where: { userId, providerId: "credential" }, data: { password: hash } });
    // Repair a legacy identity missing its credentials, without creating another user record.
    if (updated.count === 0) await tx.account.create({ data: { id: randomUUID(), userId, accountId: userId, providerId: "credential", password: hash } });
    await tx.user.update({ where: { id: userId }, data: { mustChangePassword: true } });
    await signOutEverywhere(tx, userId);
    await record(tx, { actor, action: "user.password_reset", subjectType: "user", subjectId: userId, subjectName: user.name });
  });
  return { password };
}

export async function resetTwoStep(db: PrismaClient, actor: AccessScope, userId: string) {
  await db.$transaction(async (tx) => {
    const user = await manageable(tx, actor, userId);
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } });
    await signOutEverywhere(tx, userId);
    await record(tx, { actor, action: "user.two_step_reset", subjectType: "user", subjectId: userId, subjectName: user.name });
  });
}

export async function setUserActive(db: PrismaClient, actor: AccessScope, userId: string, active: boolean) {
  await db.$transaction(async (tx) => {
    const user = await manageable(tx, actor, userId);
    if (active) {
      requireSiteAssignment(user.allSites, user.sites);
      if (!await tx.account.findFirst({ where: { userId, providerId: "credential", password: { not: null } }, select: { id: true } })) {
        throw new Refused("Reset this user's password before activating the account.");
      }
    } else {
      if (userId === actor.userId) throw new Refused("You cannot deactivate yourself.");
      await keepAnAdministrator(tx, user);
      await signOutEverywhere(tx, userId);
    }
    await tx.user.update({ where: { id: userId }, data: { active } });
    await record(tx, { actor, action: active ? "user.activated" : "user.deactivated", subjectType: "user", subjectId: userId, subjectName: user.name });
  });
}

/** Archive the identity; never delete the referenced user row or business history. */
export async function deleteUser(db: PrismaClient, actor: AccessScope, userId: string) {
  requirePermission(actor, "user.manage");
  if (actor.roleName !== ADMINISTRATOR) throw new Refused("Only administrators can delete users.");
  if (userId === actor.userId) throw new Refused("You cannot delete your own account.");
  await db.$transaction(async (tx) => {
    const user = await manageable(tx, actor, userId);
    await keepAnAdministrator(tx, user);
    await signOutEverywhere(tx, userId);
    await tx.account.deleteMany({ where: { userId } });
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.user.update({
      where: { id: userId },
      data: { active: false, deletedAt: new Date(), twoFactorEnabled: false, twoStepDueAt: null },
    });
    await record(tx, {
      actor, action: "user.deleted", subjectType: "user", subjectId: userId,
      before: { name: user.name, role: user.role.name, active: user.active },
      after: { name: user.name, role: user.role.name, active: false, archived: true },
    });
  });
}

/** Explicit recovery of the same person only. Never silently revive an archived identity on duplicate creation. */
export async function restoreUser(db: PrismaClient, actor: AccessScope, userId: string, input: Assignment) {
  requirePermission(actor, "user.manage");
  if (actor.roleName !== ADMINISTRATOR) throw new Refused("Only administrators can restore users.");
  const { siteIds: requestedSites, ...data } = assignment.parse(input);
  const siteIds = [...new Set(requestedSites)];
  requireSiteAssignment(data.allSites, siteIds);
  const password = newPassword();
  const hash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    const user = await manageable(tx, actor, userId, true);
    const role = await checkAssignment(tx, actor, { ...data, siteIds });
    await signOutEverywhere(tx, userId);
    await tx.account.deleteMany({ where: { userId } });
    await tx.twoFactor.deleteMany({ where: { userId } });
    await tx.userSite.deleteMany({ where: { userId } });
    await tx.user.update({ where: { id: userId }, data: {
      roleId: role.id, allSites: data.allSites, active: true, deletedAt: null,
      mustChangePassword: true, twoFactorEnabled: false, twoStepDueAt: null,
      sites: { create: data.allSites ? [] : siteIds.map(siteId => ({ siteId })) },
    } });
    await tx.account.create({ data: { id: randomUUID(), userId, accountId: userId, providerId: "credential", password: hash } });
    await record(tx, { actor, action: "user.restored", subjectType: "user", subjectId: userId,
      before: { name: user.name, role: user.role.name, archived: true },
      after: { name: user.name, role: role.name, sites: data.allSites ? "all" : siteIds, archived: false },
    });
  });
  return { password };
}
