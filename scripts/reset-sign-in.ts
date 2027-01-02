// For a locked-out last administrator: new temporary password, second step removed, sessions ended.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { record } from "../src/features/audit/application/record";
import { normalizeMobile } from "../src/features/identity/domain/credentials";
import { connect } from "../src/infrastructure/connect";
import { requireEnv } from "../src/infrastructure/env";

const mobile = normalizeMobile(process.argv[2] ?? "");
if (!mobile) throw new Error("Usage: npx tsx scripts/reset-sign-in.ts <10-digit mobile>");

const db = connect(requireEnv("MIGRATE_DATABASE_URL"));
try {
  const user = await db.user.findUniqueOrThrow({ where: { phoneNumber: mobile } });
  if (user.deletedAt) throw new Error("That account was deleted and cannot be reset.");
  const temporary = randomBytes(12).toString("base64url");
  const password = await hashPassword(temporary);
  await db.$transaction(async (tx) => {
    await tx.account.updateMany({ where: { userId: user.id, providerId: "credential" }, data: { password } });
    await tx.twoFactor.deleteMany({ where: { userId: user.id } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await tx.user.update({ where: { id: user.id }, data: { twoFactorEnabled: false, mustChangePassword: true, active: true } });
    await record(tx, { actor: { userId: null, userName: "Server console" }, action: "user.sign_in_reset", subjectType: "user", subjectId: user.id, subjectName: user.name });
  });
  console.log(`Temporary password for ${user.name}: ${temporary}`);
} finally {
  await db.$disconnect();
}
