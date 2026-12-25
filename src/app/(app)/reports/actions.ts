"use server";

import { revalidatePath } from "next/cache";
import type { ReportInput } from "@/features/operations/application/input";
import * as reports from "@/features/operations/application/reports";
import { db } from "@/infrastructure/db";
import { attempt, text, type FormState } from "../../form-state";
import { requireUser } from "../../session";

const actor = async () => (await requireUser()).scope;

function done(message: string): FormState {
  revalidatePath("/", "layout");
  return { message };
}

export async function saveReport(siteId: number, date: string, input: ReportInput, submit: boolean) {
  return attempt(async () => {
    const who = await actor();
    const saved = await reports.saveReport(db(), who, siteId, date, input);
    if (submit) await reports.submitReport(db(), who, siteId, date, saved.version);
    return done(submit ? "Saved and submitted to the office." : "Saved.");
  });
}

export async function submitReport(siteId: number, date: string, version: number) {
  return attempt(async () => {
    await reports.submitReport(db(), await actor(), siteId, date, version);
    return done("Submitted to the office.");
  });
}

export async function verifyReport(siteId: number, date: string, version: number) {
  return attempt(async () => {
    await reports.verifyReport(db(), await actor(), siteId, date, version);
    return done("Verified.");
  });
}

export async function adjustStock(siteId: number, date: string, _: FormState, form: FormData) {
  return attempt(async () => {
    await reports.adjustStock(db(), await actor(), siteId, date, { litres: Number(text(form, "litres")), reason: text(form, "reason") });
    return done("Adjustment recorded.");
  });
}

export async function removeReport(siteId: number, date: string, _: FormState, form: FormData) {
  return attempt(async () => {
    await reports.removeReport(db(), await actor(), siteId, date, text(form, "reason"));
    return done("Report removed.");
  });
}
