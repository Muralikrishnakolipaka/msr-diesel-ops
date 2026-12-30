import writeExcelFile, { type FileContent, type Sheet } from "write-excel-file/node";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import type { Cell } from "@/features/operations/application/export";
import { unexpected } from "./unexpected";

/** Runs an export and answers with the file, or with the reason it was refused. */
export async function excelResponse(build: () => Promise<({ rows: Cell[][] } | { sheets: Sheet<FileContent>[] }) & { filename: string }>) {
  try {
    const workbook = await build();
    const { filename } = workbook;
    const file = await ("sheets" in workbook ? writeExcelFile(workbook.sheets) : writeExcelFile(workbook.rows)).toBuffer();
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename.replace(/[^A-Za-z0-9._-]/g, "-")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof Refused) return new Response(error.message, { status: 403 });
    if (error instanceof z.ZodError) return new Response(error.issues[0]?.message ?? "Check the request.", { status: 400 });
    unstable_rethrow(error);
    return new Response(unexpected(error), { status: 500 });
  }
}
