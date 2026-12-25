import { notFound } from "next/navigation";
import { Refused } from "@/features/identity/domain/access";
import { getReport } from "@/features/operations/application/reports";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../../../session";

/** The report named by the address, for whoever is signed in. */
export async function load(params: Promise<{ siteId: string; date: string }>) {
  const { siteId, date } = await params;
  const { scope } = await requireUser();
  if (!/^\d{1,9}$/.test(siteId)) notFound();
  try {
    return { scope, view: await getReport(db(), scope, Number(siteId), date), refused: null };
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    return { scope, view: null, refused: error.message };
  }
}
