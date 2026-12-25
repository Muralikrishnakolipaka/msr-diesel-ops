"use server";

import { revalidatePath } from "next/cache";
import { addVehicleType, setVehicleTypeActive } from "@/features/operations/application/lists";
import { db } from "@/infrastructure/db";
import { attempt, text, type FormState } from "../../form-state";
import { requireUser } from "../../session";

export async function addType(_: FormState, form: FormData) {
  return attempt(async () => {
    await addVehicleType(db(), (await requireUser()).scope, text(form, "label"));
    revalidatePath("/lists");
    return { message: "Added." };
  });
}

export async function setTypeActive(id: number, active: boolean) {
  return attempt(async () => {
    await setVehicleTypeActive(db(), (await requireUser()).scope, id, active);
    revalidatePath("/lists");
    return { message: active ? "Offered again." : "No longer offered." };
  });
}
