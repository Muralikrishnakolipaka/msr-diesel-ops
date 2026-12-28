"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as assets from "@/features/plant/application/assets";
import { db } from "@/infrastructure/db";
import { attempt, checked, text, type FormState } from "../../form-state";
import { requireUser } from "../../session";

const actor = async () => (await requireUser()).scope;
const num = (form: FormData, name: string) => (text(form, name) ? Number(text(form, name)) : null);
const custom = (form: FormData) =>
  Object.fromEntries([...form.entries()].filter(([name]) => name.startsWith("custom.")).map(([name, value]) => [name.slice(7), String(value)]));

const fields = (form: FormData) => ({
  typeId: num(form, "typeId") ?? 0,
  statusId: num(form, "statusId"),
  year: num(form, "year"),
  make: text(form, "make"), model: text(form, "model"), registration: text(form, "registration"), chassis: text(form, "chassis"),
  engine: text(form, "engine"), owner: text(form, "owner"), statusReason: text(form, "statusReason"), remarks: text(form, "remarks"),
  registeredOn: text(form, "registeredOn"), insuranceOn: text(form, "insuranceOn"), fitnessOn: text(form, "fitnessOn"),
  taxOn: text(form, "taxOn"), permitOn: text(form, "permitOn"), pollutionOn: text(form, "pollutionOn"),
  taxLifetime: checked(form, "taxLifetime"),
  custom: custom(form),
});

export async function addAsset(_: FormState, form: FormData) {
  let id = 0;
  const result = await attempt(async () => {
    id = await assets.saveAsset(db(), await actor(), null, fields(form), { siteId: num(form, "siteId") });
    return {};
  });
  if (result.error) return result;
  revalidatePath("/assets");
  redirect(`/assets/${id}`);
}

export interface NewMachine {
  typeId: string;
  registration: string;
  make: string;
  model: string;
  year: string;
}

export async function addMachines(siteId: number | null, rows: NewMachine[]) {
  return attempt(async () => {
    const machines = rows.map((r) => ({
      typeId: Number(r.typeId), statusId: null, year: r.year ? Number(r.year) : null,
      make: r.make, model: r.model, registration: r.registration,
      chassis: "", engine: "", owner: "", statusReason: "", remarks: "",
      registeredOn: "", insuranceOn: "", fitnessOn: "", taxOn: "", permitOn: "", pollutionOn: "",
      taxLifetime: false, custom: {},
    }));
    const count = await assets.addAssets(db(), await actor(), machines, siteId);
    return done(`${count} machines added.`);
  });
}

function done(message: string): FormState {
  revalidatePath("/assets", "layout");
  return { message };
}

export async function editAsset(id: number, version: number, _: FormState, form: FormData) {
  return attempt(async () => {
    await assets.saveAsset(db(), await actor(), id, fields(form), { version });
    return done("Saved.");
  });
}

export async function moveAsset(id: number, _: FormState, form: FormData) {
  return attempt(async () => {
    await assets.moveAsset(db(), await actor(), id, num(form, "siteId"), text(form, "on"));
    return done("Moved.");
  });
}

export async function disposeAsset(id: number, how: "sold" | "retired" | "back", _: FormState, form: FormData) {
  return attempt(async () => {
    await assets.disposeAsset(db(), await actor(), id, how, text(form, "on"));
    return done(how === "back" ? "Back in use." : how === "sold" ? "Marked sold." : "Retired.");
  });
}
