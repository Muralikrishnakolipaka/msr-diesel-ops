export const SITE_REQUIRED = "Choose at least one site, or all sites.";

export function hasSiteAssignment(allSites: boolean, siteIds: readonly unknown[]): boolean {
  return allSites || siteIds.length > 0;
}
