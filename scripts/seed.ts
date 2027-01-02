// Creates the built-in roles, starter lists and starter dashboard. No accounts: scripts/admin.sh. Safe to run again.
import "dotenv/config";
import { STARTER_CHARTS, STARTER_DASHBOARD } from "../src/features/analytics/domain/starter";
import { REASONS, STATUSES, VEHICLE_TYPES } from "../src/features/operations/domain/lists";
import { ADMINISTRATOR, PAYMENT_USER, SEEDED_ROLES } from "../src/features/identity/domain/permissions";
import { connect } from "../src/infrastructure/connect";
import { requireEnv } from "../src/infrastructure/env";

const db = connect(requireEnv("MIGRATE_DATABASE_URL"));
try {
  for (const [name, permissions] of Object.entries(SEEDED_ROLES)) {
    const existing = await db.role.findUnique({ where: { name } });
    // Administrator and Payment user are fixed; all other roles keep administrator customizations.
    if (existing && name !== ADMINISTRATOR && name !== PAYMENT_USER) continue;
    const role = existing ?? (await db.role.create({ data: { name, isSystem: true } }));
    await db.$transaction(async (tx) => {
      if (name === PAYMENT_USER) {
        await tx.rolePermission.deleteMany({ where: { roleId: role.id, permission: { notIn: [...permissions] } } });
        await tx.role.update({ where: { id: role.id }, data: { isSystem: true } });
      }
      await tx.rolePermission.createMany({ data: permissions.map((permission) => ({ roleId: role.id, permission })), skipDuplicates: true });
    });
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
} finally {
  await db.$disconnect();
}
