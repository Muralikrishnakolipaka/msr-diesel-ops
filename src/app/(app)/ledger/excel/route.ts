import { ledgerSheet } from "@/features/operations/application/export";
import { reportWorkbook, rangeHeading } from "@/features/exports/report-workbook";
import { db } from "@/infrastructure/db";
import { reportResponse } from "../../../download";
import { requireUser } from "../../../session";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const { scope } = await requireUser();
  return reportResponse(request, async () => {
    const book = await ledgerSheet(db(), scope, Number(query.get("site")), query.get("from") || undefined, query.get("to") || undefined);
    return { sheets:reportWorkbook({title:"Diesel Ledger",heading:rangeHeading(book.from,book.to),metadata:[String(book.rows[0][1]?.value??"")],rows:book.rows.slice(2)}), filename: `ledger-${book.code}-${book.from}-${book.to}.xlsx` };
  });
}
