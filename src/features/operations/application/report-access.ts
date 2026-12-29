import { type AccessScope, isSiteManager, Refused } from "@/features/identity/domain/access";
import { today, type ReportStatus } from "../domain/report";

/** Site managers enter today's draft only. The office handles corrections to earlier or sent reports. */
export function siteManagerReadOnly(actor: AccessScope, date: string, status: ReportStatus | null): boolean {
  return isSiteManager(actor) && (date !== today() || (status !== null && status !== "draft"));
}

export function requireSiteManagerWritable(actor: AccessScope, date: string, status: ReportStatus | null): void {
  if (siteManagerReadOnly(actor, date, status)) {
    throw new Refused("Previous and submitted reports are read-only for Site managers. Ask the office to correct this report.");
  }
}
