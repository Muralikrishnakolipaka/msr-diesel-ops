import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, requirePermission } from "@/features/identity/domain/access";
import { toLogoPng } from "@/infrastructure/image";
import { DEFAULTS, type Settings, settingsInput } from "../domain/settings";
import { displayCompanyName } from "../domain/branding";

export async function getSettings(db: PrismaClient): Promise<Settings> {
  const row = await db.appSetting.findUnique({ where: { id: 1 }, omit: { logo: true } });
  if (!row) return DEFAULTS;
  const { companyName, lockDays, warningDays, leadDays, unusualPercent, entryFrom, entryTo } = row;
  return { companyName: displayCompanyName(companyName), lockDays, warningDays, leadDays, unusualPercent, entryFrom, entryTo };
}

export async function getLogo(db: PrismaClient) {
  return (await db.appSetting.findUnique({ where: { id: 1 }, select: { logo: true } }))?.logo ?? null;
}

export async function saveSettings(db: PrismaClient, actor: AccessScope, raw: unknown, logoFile?: Buffer) {
  requirePermission(actor, "setting.manage");
  const data = settingsInput.parse(raw);
  const logo = logoFile ? await toLogoPng(logoFile) : undefined;
  const before = await getSettings(db);
  await db.$transaction(async (tx) => {
    await tx.appSetting.upsert({ where: { id: 1 }, create: { id: 1, ...data, logo }, update: { ...data, logo } });
    await record(tx, {
      actor, action: "settings.changed", subjectType: "settings", subjectId: "1",
      before: { ...before }, after: { ...data, ...(logo && { logo: "replaced" }) },
    });
  });
}
