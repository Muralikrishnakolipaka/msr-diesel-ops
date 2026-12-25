import { ledgerSheet } from "@/features/operations/application/export";
import { db } from "@/infrastructure/db";
import { excelResponse } from "../../../download";
import { requireUser } from "../../../session";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const { scope } = await requireUser();
  return excelResponse(async () => {
    const book = await ledgerSheet(db(), scope, Number(query.get("site")), query.get("from") || undefined, query.get("to") || undefined);
    return { rows: book.rows, filename: `ledger-${book.code}-${book.from}-${book.to}.xlsx` };
  });
}
