// Empties the test database. Children first, so foreign keys hold.
import type { PrismaClient } from "@/generated/prisma/client";

const TABLES = [
  "serviceRecord", "indentItem", "paymentNotification", "paymentEvent", "paymentInvoice", "payment", "paymentBatch", "auditSeal", "auditLog", "backupUpload", "backupRun", "backupDestination", "backupPlan", "appSetting", "dashboardChart", "dashboardRole", "dashboard", "chart", "stockAdjustment", "changeRequest", "issueLine", "dailyReport", "assetAssignment", "asset", "fieldDefinition", "listItem",
  "session", "account", "twoFactor", "verification", "userSite", "user", "rolePermission", "role", "site",
] as const;

export async function emptyTestDatabase(owner: PrismaClient) {
  for (const table of TABLES) await (owner[table] as { deleteMany(): Promise<unknown> }).deleteMany();
}
