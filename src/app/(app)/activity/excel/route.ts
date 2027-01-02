import { described, exportActivity } from "@/features/audit/application/log";
import type { Cell } from "@/features/operations/application/export";
import { rangeHeading, reportWorkbook } from "@/features/exports/report-workbook";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { reportResponse } from "@/app/download";
import { requireUser } from "@/app/session";
import { filterFrom, when } from "../shared";

// Excel refuses a longer cell.
const LONGEST = 32_000;
const text = (value: string): Cell => ({ value: value.slice(0, LONGEST), type: String });
const heading = (value: string): Cell => ({ value, type: String, fontWeight: "bold" });

export async function GET(request: Request) {
  const { scope } = await requireUser();
  const query = new URL(request.url).searchParams;
  return reportResponse(request, async () => {
    const filter = filterFrom((name) => query.get(name) || undefined);
    const { entries, fingerprint } = await exportActivity(db(), scope, filter);
    const names = new Map((await listSites(db(), scope)).map((site) => [site.id, site.name]));
    const siteName = (id: number) => names.get(id) ?? `Site ${id}`;
    const rows = entries.map((entry) => {
      const { action, subject, changes } = described(entry, siteName);
      return [String(entry.id), when.format(entry.at), entry.actorName, action, subject, entry.siteId ? siteName(entry.siteId) : "", changes.join("\n"), entry.device ?? "", entry.address ?? ""].map(text);
    });
    return {
      sheets: reportWorkbook({
        title: "Activity log", heading: rangeHeading(filter.from, filter.to), name: "Activity",
        metadata: [`Downloaded ${when.format(new Date())} by ${scope.userName}. ${fingerprint ? `Log fingerprint ${fingerprint}` : ""}`.trim()],
        rows: [["Entry", "Date and time", "Person", "Action", "About", "Site", "Change", "Device", "Network address"].map(heading), ...rows],
      }),
      filename: "activity-log.xlsx",
    };
  });
}
