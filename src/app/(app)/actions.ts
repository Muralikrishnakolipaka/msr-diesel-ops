"use server";

import { revalidatePath } from "next/cache";
import { saveRole } from "@/features/identity/application/roles";
import * as users from "@/features/identity/application/users";
import { createSite, updateSite } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { attempt, checked, text, type FormState } from "../form-state";
import { requireUser } from "../session";

// Each action re-reads who is asking; the use case decides whether they may.
const actor = async () => (await requireUser()).scope;

const assignment = (form: FormData) => ({
  name: text(form, "name"),
  roleId: text(form, "roleId"),
  allSites: checked(form, "allSites"),
  siteIds: form.getAll("siteIds").map(String),
});

function done(path: string, message: string, secret?: string): FormState {
  revalidatePath(path);
  return { message, secret };
}

export async function addUser(_: FormState, form: FormData) {
  return attempt(async () => {
    const { password } = await users.createUser(db(), await actor(), { ...assignment(form), mobile: text(form, "mobile") });
    return done("/users", "Added. Give them this temporary password; it is shown only now:", password);
  });
}

export async function editUser(userId: string, _: FormState, form: FormData) {
  return attempt(async () => {
    await users.updateUser(db(), await actor(), userId, assignment(form));
    return done("/users", "Saved.");
  });
}

export async function resetPassword(userId: string) {
  return attempt(async () => {
    const { password } = await users.resetPassword(db(), await actor(), userId);
    return done("/users", "New temporary password, shown only now:", password);
  });
}

export async function resetTwoStep(userId: string) {
  return attempt(async () => {
    await users.resetTwoStep(db(), await actor(), userId);
    return done("/users", "Two-step sign-in cleared. Setting it up again is optional.");
  });
}

export async function setActive(userId: string, active: boolean) {
  return attempt(async () => {
    await users.setUserActive(db(), await actor(), userId, active);
    return done("/users", active ? "Activated." : "Deactivated and signed out.");
  });
}

export async function deleteUser(userId: string) {
  return attempt(async () => {
    await users.deleteUser(db(), await actor(), userId);
    return done("/users", "User deleted. Historical records retained.");
  });
}

export async function restoreUser(userId: string, _: FormState, form: FormData) {
  return attempt(async () => {
    const { password } = await users.restoreUser(db(), await actor(), userId, assignment(form));
    return done("/users", "Account restored. Give them this new temporary password:", password);
  });
}

export async function storeRole(roleId: number | null, _: FormState, form: FormData) {
  return attempt(async () => {
    await saveRole(db(), await actor(), roleId, { name: text(form, "name"), permissions: form.getAll("permissions").map(String) });
    return done("/roles", "Saved.");
  });
}

export async function addSite(_: FormState, form: FormData) {
  return attempt(async () => {
    await createSite(db(), await actor(), { name: text(form, "name"), code: text(form, "code") });
    return done("/sites", "Site added.");
  });
}

export async function editSite(siteId: number, _: FormState, form: FormData) {
  return attempt(async () => {
    await updateSite(db(), await actor(), siteId, { name: text(form, "name"), code: text(form, "code"), active: checked(form, "active") });
    return done("/sites", "Saved.");
  });
}
