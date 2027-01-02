// What someone with access to the server may do: scripts/admin.ts. Nothing here is reachable from the web.
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { Refused } from "../domain/access";
import { normalizeMobile, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, placeholderEmail } from "../domain/credentials";
import { ADMINISTRATOR } from "../domain/permissions";
import { newUserInput } from "./users";

const CONSOLE = { userId: null, userName: "Server console" };

function checkPassword(password: string) {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new Refused(`Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`);
  }
}

async function find(db: PrismaClient, mobile: string) {
  const user = await db.user.findUnique({ where: { phoneNumber: normalizeMobile(mobile) ?? "" } });
  if (!user || user.deletedAt) throw new Refused("No account has that mobile number.");
  return user;
}

async function endSessions(tx: Prisma.TransactionClient, userId: string) {
  await tx.session.deleteMany({ where: { userId } });
  await tx.verification.deleteMany({ where: { value: userId } });
}

/** An administrator with every permission and all sites. They chose the password, so it is not temporary. */
export async function createAdministrator(db: PrismaClient, input: { mobile: string; name: string; password: string }) {
  const mobile = newUserInput.shape.mobile.parse(input.mobile);
  const name = newUserInput.shape.name.parse(input.name);
  checkPassword(input.password);
  const hash = await hashPassword(input.password);
  const id = randomUUID();
  await db.$transaction(async (tx) => {
    if (await tx.user.findUnique({ where: { phoneNumber: mobile } })) throw new Refused("That mobile number already has an account.");
    const role = await tx.role.findUniqueOrThrow({ where: { name: ADMINISTRATOR } });
    await tx.user.create({
      data: { id, name, phoneNumber: mobile, email: placeholderEmail(mobile), roleId: role.id, allSites: true, mustChangePassword: false },
    });
    await tx.account.create({ data: { id: randomUUID(), userId: id, accountId: id, providerId: "credential", password: hash } });
    await record(tx, { actor: CONSOLE, action: "user.created", subjectType: "user", subjectId: id, after: { name, mobile, role: ADMINISTRATOR } });
  });
}

export async function setPassword(db: PrismaClient, mobile: string, password: string) {
  checkPassword(password);
  const user = await find(db, mobile);
  const hash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.account.updateMany({ where: { userId: user.id, providerId: "credential" }, data: { password: hash } });
    await tx.user.update({ where: { id: user.id }, data: { mustChangePassword: false, active: true } });
    await endSessions(tx, user.id);
    await record(tx, { actor: CONSOLE, action: "user.password_reset", subjectType: "user", subjectId: user.id, subjectName: user.name });
  });
  return user.name;
}

/** Removes the authenticator, for a lost or changed phone. It is set up again at the next sign-in. */
export async function removeTwoStep(db: PrismaClient, mobile: string) {
  const user = await find(db, mobile);
  await db.$transaction(async (tx) => {
    await tx.twoFactor.deleteMany({ where: { userId: user.id } });
    await tx.user.update({ where: { id: user.id }, data: { twoFactorEnabled: false } });
    await endSessions(tx, user.id);
    await record(tx, { actor: CONSOLE, action: "user.two_step_reset", subjectType: "user", subjectId: user.id, subjectName: user.name });
  });
  return user.name;
}

/** The account that outlives a clean: the oldest administrator. */
export async function firstAdministrator(db: PrismaClient) {
  const user = await db.user.findFirst({ where: { role: { name: ADMINISTRATOR }, deletedAt: null }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  if (!user) throw new Refused("There is no administrator to keep. Create one first: admin.sh create.");
  return user;
}

/**
 * Empties the database for a fresh start, keeping one account with its password and second step.
 * The one place business data and the audit log are really deleted. Run the seed afterwards for the starter lists.
 */
export async function cleanData(db: PrismaClient) {
  const kept = await firstAdministrator(db);
  if (await db.paymentBatch.count()) throw new Refused("Daily Payments exist. The diesel clean command cannot remove financial records.");
  if (await db.indentItem.count() || await db.serviceRecord.count()) throw new Refused("Indent or service records exist. The diesel clean command cannot remove these historical records.");
  const others = { userId: { not: kept.id } };
  await db.$transaction(
    async (tx) => {
      // Children before parents: every relation refuses to delete a row that is still used.
      await tx.dashboardRole.deleteMany();
      await tx.dashboardChart.deleteMany();
      await tx.dashboard.deleteMany();
      await tx.chart.deleteMany();
      await tx.backupUpload.deleteMany();
      await tx.backupRun.deleteMany();
      await tx.backupPlan.deleteMany();
      await tx.backupDestination.deleteMany();
      await tx.changeRequest.deleteMany();
      await tx.stockAdjustment.deleteMany();
      await tx.issueLine.deleteMany();
      await tx.dailyReport.deleteMany();
      await tx.assetAssignment.deleteMany();
      await tx.asset.deleteMany();
      await tx.listItem.deleteMany();
      await tx.fieldDefinition.deleteMany();
      await tx.userSite.deleteMany();
      await tx.site.deleteMany();
      await tx.appSetting.deleteMany();
      await tx.session.deleteMany();
      await tx.verification.deleteMany();
      await tx.twoFactor.deleteMany({ where: others });
      await tx.account.deleteMany({ where: others });
      await tx.user.deleteMany({ where: { id: { not: kept.id } } });
      await tx.rolePermission.deleteMany({ where: { role: { isSystem: false } } });
      await tx.role.deleteMany({ where: { isSystem: false } });
      await tx.user.update({ where: { id: kept.id }, data: { active: true } });
      await tx.auditSeal.deleteMany();
      await tx.auditLog.deleteMany();
      await record(tx, { actor: CONSOLE, action: "database.cleaned", subjectType: "user", subjectId: kept.id, subjectName: kept.name });
    },
    { timeout: 120_000 },
  );
  return kept.name;
}
