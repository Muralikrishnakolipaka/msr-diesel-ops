import { dayReportSheet } from "@/features/analytics/application/day-reports";
import { db } from "@/infrastructure/db";
import { excelResponse } from "../../../../download";
import { requireUser } from "../../../../session";
import { filters } from "../../filters";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const { scope } = await requireUser();
  return excelResponse(async () => dayReportSheet(db(), scope, query.show ?? "", (await filters(scope, query)).range));
}
