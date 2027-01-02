export const PERMISSIONS = {
  "indent.view": "See spare part requests and purchase history",
  "indent.create": "Create, correct and delete own unconfirmed spare part requests",
  "indent.confirm": "Confirm purchases, correct and delete indent records",
  "indent.export": "Download indent records",
  "service.view": "See vehicle service records",
  "service.create": "Record vehicle service",
  "service.export": "Download service records",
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
export const PAYMENT_USER = "Payment user";
export const PAYMENT_USER_PERMISSIONS = ["payment.view", "payment.create", "payment.export"] as const satisfies readonly Permission[];
export const isPaymentUser = (name?: string) => name?.trim().toLowerCase() === PAYMENT_USER.toLowerCase();

/** The payment-only role is fixed even if old or manually edited grants contain extra permissions. */
export function effectivePermissions(roleName: string, permissions: Iterable<string>): Permission[] {
  return isPaymentUser(roleName) ? [...PAYMENT_USER_PERMISSIONS] : [...permissions].filter(isPermission);
}

export const SEEDED_ROLES: Record<string, readonly Permission[]> = {
  [ADMINISTRATOR]: ALL_PERMISSIONS,
  [DIRECTOR]: ["payment.view", "payment.approve", "payment.export"],
  [PAYMENT_USER]: PAYMENT_USER_PERMISSIONS,
  "Site manager": ["indent.view", "indent.create", "indent.export", "service.view", "service.create", "service.export", "report.view", "report.create", "report.edit", "report.export", "asset.view", "dashboard.view"],
  "Office checker": ["indent.view", "indent.confirm", "indent.export", "service.view", "service.export", "report.view", "report.verify", "report.edit", "report.export", "asset.view", "dashboard.view"],
  Viewer: ["indent.view", "indent.export", "service.view", "service.export", "report.view", "report.export", "asset.view", "dashboard.view"],
};
