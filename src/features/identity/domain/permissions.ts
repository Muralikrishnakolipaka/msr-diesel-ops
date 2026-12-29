export const PERMISSIONS = {
  "payment.view": "See daily payments",
  "payment.create": "Enter and submit daily payments",
  "payment.approve": "Decide payments (Director role only)",
  "payment.export": "Download daily payments",
  "report.view": "See daily reports",
  "report.create": "Enter daily reports",
  "report.edit": "Correct daily reports",
  "report.edit_locked": "Change reports after the lock period",
  "report.verify": "Verify submitted reports",
  "report.edit_verified": "Change verified reports",
  "report.delete": "Remove reports",
  "report.export": "Download reports",
  "stock.adjust": "Record a stock adjustment",
  "asset.view": "See plant and machinery",
  "asset.manage": "Add and change plant and machinery",
  "dashboard.view": "See dashboards",
  "chart.manage": "Build charts",
  "user.manage": "Add and manage users",
  "role.manage": "Manage roles",
  "site.manage": "Manage sites",
  "list.manage": "Manage drop-down lists",
  "field.manage": "Manage custom fields",
  "setting.manage": "Change settings",
  "backup.run": "Run a backup",
  "backup.manage": "Manage backups",
  "audit.view": "See the activity log",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];
export const isPermission = (value: string): value is Permission => Object.hasOwn(PERMISSIONS, value);

export const ADMINISTRATOR = "Administrator";
export const DIRECTOR = "Director";

export const SEEDED_ROLES: Record<string, readonly Permission[]> = {
  [ADMINISTRATOR]: ALL_PERMISSIONS,
  [DIRECTOR]: ["payment.view", "payment.approve", "payment.export"],
  "Payment user": ["payment.view", "payment.create", "payment.export"],
  "Site manager": ["report.view", "report.create", "report.edit", "report.export", "asset.view", "dashboard.view"],
  "Office checker": ["report.view", "report.verify", "report.edit", "report.export", "asset.view", "dashboard.view"],
  Viewer: ["report.view", "report.export", "asset.view", "dashboard.view"],
};
