"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as charts from "@/features/analytics/application/charts";
import type { ChartDefinition } from "@/features/analytics/domain/chart";
import { db } from "@/infrastructure/db";
import { attempt, text, type FormState } from "../../form-state";
import { requireUser } from "../../session";

export async function saveChart(id: number | null, definition: ChartDefinition, _: FormState, form: FormData) {
  const result = await attempt(async () => {
    await charts.saveChart(db(), (await requireUser()).scope, id, text(form, "name"), definition);
    return {};
  });
  if (result.error) return result;
  revalidatePath("/charts");
  redirect("/charts?saved=1");
}

export async function archiveChart(id: number, archived: boolean) {
  await charts.archiveChart(db(), (await requireUser()).scope, id, archived);
  revalidatePath("/charts");
}

export async function saveDashboard(id: number | null, _: FormState, form: FormData) {
  return attempt(async () => {
    await charts.saveDashboard(db(), (await requireUser()).scope, id, {
      name: text(form, "name"),
      chartIds: form.getAll("chart").map(Number),
      roleIds: form.getAll("role").map(Number),
    });
    revalidatePath("/charts");
    return { message: "Dashboard saved." };
  });
}
