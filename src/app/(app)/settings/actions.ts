"use server";

import { revalidatePath } from "next/cache";
import * as settings from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import { attempt, type FormState, text } from "../../form-state";
import { requireUser } from "../../session";

export async function saveSettings(_: FormState, form: FormData) {
  return attempt(async () => {
    const logo = form.get("logo");
    await settings.saveSettings(
      db(),
      (await requireUser()).scope,
      Object.fromEntries(["companyName", "lockDays", "warningDays", "leadDays", "unusualPercent", "entryFrom", "entryTo"].map((name) => [name, text(form, name)])),
      logo instanceof File && logo.size > 0 ? Buffer.from(await logo.arrayBuffer()) : undefined,
    );
    revalidatePath("/", "layout");
    return { message: "Settings saved." };
  });
}
