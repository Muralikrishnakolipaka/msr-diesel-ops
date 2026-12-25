"use server";

import { revalidatePath } from "next/cache";
import { addListItem, setListItemActive } from "@/features/operations/application/lists";
import { db } from "@/infrastructure/db";
import { attempt, text, type FormState } from "../../form-state";
import { requireUser } from "../../session";

export async function addItem(listKey: string, _: FormState, form: FormData) {
  return attempt(async () => {
    await addListItem(db(), (await requireUser()).scope, listKey, text(form, "label"));
    revalidatePath("/lists");
    return { message: "Added." };
  });
}

export async function setItemActive(id: number, active: boolean) {
  return attempt(async () => {
    await setListItemActive(db(), (await requireUser()).scope, id, active);
    revalidatePath("/lists");
    return { message: active ? "Offered again." : "No longer offered." };
  });
}
