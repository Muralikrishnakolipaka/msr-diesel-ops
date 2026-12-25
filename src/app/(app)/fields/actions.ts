"use server";

import { revalidatePath } from "next/cache";
import * as fields from "@/features/fields/application/fields";
import type { Entity, FieldType } from "@/features/fields/domain/custom";
import { db } from "@/infrastructure/db";
import { attempt, checked, text, type FormState } from "../../form-state";
import { requireUser } from "../../session";

export async function addField(_: FormState, form: FormData) {
  return attempt(async () => {
    await fields.addField(db(), (await requireUser()).scope, {
      entity: text(form, "entity") as Entity,
      label: text(form, "label"),
      type: text(form, "type") as FieldType,
      required: checked(form, "required"),
      options: text(form, "options").split("\n").map((o) => o.trim()).filter(Boolean),
    });
    revalidatePath("/fields");
    return { message: "Field added." };
  });
}

export async function changeField(id: number, _: FormState, form: FormData) {
  return attempt(async () => {
    await fields.changeField(db(), (await requireUser()).scope, id, { required: checked(form, "required"), archived: checked(form, "archived") });
    revalidatePath("/fields");
    return { message: "Saved." };
  });
}
