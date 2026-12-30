import { reportSheet } from "@/features/operations/application/export";
import { reportWorkbook, dateHeading } from "@/features/exports/report-workbook";
import { db } from "@/infrastructure/db";
import { reportResponse } from "../../../../../download";
import { requireUser } from "../../../../../session";

export async function GET(request: Request, { params }: RouteContext<"/reports/[siteId]/[date]/excel">) {
  const { siteId, date } = await params;
  const { scope } = await requireUser();
  return reportResponse(request, async () => {
    const rows=await reportSheet(db(),scope,Number(siteId),date);
    return {
      sheets:reportWorkbook({title:"Daily Progress Report",heading:dateHeading(date),metadata:[`Site: ${rows[0][1]?.value??""} · Status: ${rows[0][3]?.value??""}`],rows:rows.slice(2)}),
      filename:`report-${siteId}-${date}.xlsx`,
    };
  });
}
