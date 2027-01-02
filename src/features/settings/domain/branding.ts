/** Public display names. Keep the install identity and report legal headings separate. */
export const COMPANY_NAME = "M.S.R Projects & Minerals";
export const COMPANY_SUBTITLE = "Asset Management Group";
export const INSTALLED_APP_NAME = "M.S.R AMG";
export const APP_DESCRIPTION = `${COMPANY_NAME} — ${COMPANY_SUBTITLE}`;

/** Upgrade legacy default names on read without changing stored settings or custom names. */
export function displayCompanyName(name: string): string {
  return ["M.S.R. Projects & Minerals", "MSR Diesel Ops", "MSR Diesel Operations"].includes(name.trim())
    ? COMPANY_NAME
    : name;
}
