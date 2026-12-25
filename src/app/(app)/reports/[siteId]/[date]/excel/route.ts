import { reportSheet } from "@/features/operations/application/export";
import { db } from "@/infrastructure/db";
import { excelResponse } from "../../../../../download";
import { requireUser } from "../../../../../session";

export async function GET(_: Request, { params }: RouteContext<"/reports/[siteId]/[date]/excel">) {
  const { siteId, date } = await params;
  const { scope } = await requireUser();
  return excelResponse(async () => ({
    rows: await reportSheet(db(), scope, Number(siteId), date),
    filename: `report-${siteId}-${date}.xlsx`,
  }));
}
