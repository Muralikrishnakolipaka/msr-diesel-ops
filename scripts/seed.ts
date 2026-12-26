// Creates the built-in roles and, on an empty system, the first administrator. Safe to run again.
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { record } from "../src/features/audit/application/record";
import { STARTER_CHARTS, STARTER_DASHBOARD } from "../src/features/analytics/domain/starter";
import { REASONS, STATUSES, VEHICLE_TYPES } from "../src/features/operations/domain/lists";
import { normalizeMobile, PASSWORD_MIN_LENGTH, placeholderEmail } from "../src/features/identity/domain/credentials";
import { ADMINISTRATOR, SEEDED_ROLES } from "../src/features/identity/domain/permissions";
import { connect } from "../src/infrastructure/connect";
import { requireEnv } from "../src/infrastructure/env";

/** What scripts/setup-env.mjs writes. */
const PLACEHOLDER_MOBILE = "9000000001";

const db = connect(requireEnv("MIGRATE_DATABASE_URL"));
try {
  for (const [name, permissions] of Object.entries(SEEDED_ROLES)) {
    const existing = await db.role.findUnique({ where: { name } });
    // Administrator always has everything; other roles keep what an administrator changed.
    if (existing && name !== ADMINISTRATOR) continue;
    const role = existing ?? (await db.role.create({ data: { name, isSystem: true } }));
    await db.rolePermission.createMany({ data: permissions.map((permission) => ({ roleId: role.id, permission })), skipDuplicates: true });
  }

  // Offered until an administrator changes a list; never re-added once the list has entries.
  const starters = {
    [VEHICLE_TYPES]: ["Mobile crusher", "Compressor", "Excavator", "Tipper", "Camper", "Tractor", "Water tanker", "Generator", "Drill"],
    [STATUSES]: ["Working", "Idle", "Breakdown"],
    [REASONS]: ["Awaiting spares", "Under repair", "No work", "No operator"],
  };
  for (const [listKey, labels] of Object.entries(starters)) {
    if ((await db.listItem.count({ where: { listKey } })) === 0) await db.listItem.createMany({ data: labels.map((label) => ({ listKey, label })) });
  }

  if ((await db.dashboard.count()) === 0 && (await db.chart.count()) === 0) {
    const dashboard = await db.dashboard.create({ data: { name: STARTER_DASHBOARD } });
    for (const [position, starter] of STARTER_CHARTS.entries()) {
      const chart = await db.chart.create({ data: { ...starter, createdBy: "Setup" } });
      await db.dashboardChart.create({ data: { dashboardId: dashboard.id, chartId: chart.id, position } });
    }
  }

  const administrators = await db.user.count({ where: { role: { name: ADMINISTRATOR } } });
  if (administrators === 0) {
    const mobile = normalizeMobile(requireEnv("ADMIN_MOBILE"));
    if (!mobile) throw new Error("ADMIN_MOBILE must be a 10-digit mobile number.");
    const role = await db.role.findUniqueOrThrow({ where: { name: ADMINISTRATOR } });
    const id = randomUUID();
    const password = await hashPassword(requireEnv("ADMIN_PASSWORD", PASSWORD_MIN_LENGTH));
    await db.user.create({
      data: { id, name: process.env.ADMIN_NAME || ADMINISTRATOR, phoneNumber: mobile, email: placeholderEmail(mobile), roleId: role.id, allSites: true },
    });
    await db.account.create({ data: { id: randomUUID(), userId: id, accountId: id, providerId: "credential", password } });
    await record(db, { actor: { userId: null, userName: "Setup" }, action: "user.created", subjectType: "user", subjectId: id });
    console.log("Created the first administrator.");
  }

  // .env starts with a made-up number. Until that account has been used, a number put there later replaces it.
  const mobile = normalizeMobile(process.env.ADMIN_MOBILE ?? "");
  const unused = await db.user.findFirst({ where: { phoneNumber: normalizeMobile(PLACEHOLDER_MOBILE)!, mustChangePassword: true } });
  if (mobile && unused && unused.phoneNumber !== mobile && (await db.user.count()) === 1) {
    await db.user.update({ where: { id: unused.id }, data: { phoneNumber: mobile, email: placeholderEmail(mobile) } });
    await record(db, { actor: { userId: null, userName: "Setup" }, action: "user.updated", subjectType: "user", subjectId: unused.id });
    console.log("Changed the first administrator's number to ADMIN_MOBILE.");
  }
} finally {
  await db.$disconnect();
}
