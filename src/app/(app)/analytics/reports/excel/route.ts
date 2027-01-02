import { isPaymentUser } from "@/features/identity/domain/permissions";
import { dayReportSheet } from "@/features/analytics/application/day-reports";
import { reportWorkbook, rangeHeading, dateHeading } from "@/features/exports/report-workbook";
import { today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { reportResponse } from "../../../../download";
import { requireUser } from "../../../../session";
import { filters } from "../../filters";

export async function GET(request: Request) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const { scope } = await requireUser();
  if (isPaymentUser(scope.roleName)) return new Response("Not available to your role", { status: 403 });
  return reportResponse(request, async () => {
    const {range}=await filters(scope,query);
    const book=await dayReportSheet(db(),scope,query.show??"",range);
    // The fleet report is a current-state snapshot, independent of the date filter.
    const heading=query.show==="fleet"?"As of "+dateHeading(today()):rangeHeading(range.from,range.to);
    return {filename:book.filename,sheets:reportWorkbook({title:String(book.rows[0][0]?.value??"Report"),heading,rows:book.rows.slice(2)})};
  });
}
