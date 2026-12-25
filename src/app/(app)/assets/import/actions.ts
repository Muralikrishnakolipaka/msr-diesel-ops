"use server";

import { revalidatePath } from "next/cache";
import readXlsxFile from "read-excel-file/node";
import { Refused } from "@/features/identity/domain/access";
import { importRegister, type Workbook } from "@/features/plant/application/import";
import { parseCsv } from "@/features/plant/domain/register";
import { db } from "@/infrastructure/db";
import { attempt, checked, text, type FormState } from "../../../form-state";
import { requireUser } from "../../../session";

const MAX_BYTES = 5 * 1024 * 1024;

export type ImportState = FormState & { summary?: Awaited<ReturnType<typeof importRegister>>; committed?: boolean };

async function readWorkbook(file: File): Promise<Workbook[]> {
  if (!file?.size) throw new Refused("Choose the Excel or CSV file.");
  if (file.size > MAX_BYTES) throw new Refused("The file is larger than 5 MB.");
  if (file.name.toLowerCase().endsWith(".csv")) return [{ sheet: "CSV", data: parseCsv(await file.text()) }];
  try {
    return (await readXlsxFile(Buffer.from(await file.arrayBuffer()))) as Workbook[];
  } catch {
    throw new Refused("That file could not be read. Save it as .xlsx or .csv and try again.");
  }
}

export async function runImport(commit: boolean, form: FormData): Promise<ImportState> {
  let outcome: ImportState = {};
  const failed = await attempt(async () => {
    const { scope } = await requireUser();
    // Permission is checked again inside; this keeps others from making the server parse files.
    if (!scope.permissions.has("asset.manage")) throw new Refused();
    const summary = await importRegister(db(), scope, await readWorkbook(form.get("file") as File), {
      sheet: text(form, "sheet") || undefined,
      withProblems: checked(form, "withProblems"),
      createSites: checked(form, "createSites"),
      commit,
    });
    if (commit) revalidatePath("/assets", "layout");
    outcome = { summary, committed: commit };
    return {};
  });
  return failed.error ? failed : outcome;
}
