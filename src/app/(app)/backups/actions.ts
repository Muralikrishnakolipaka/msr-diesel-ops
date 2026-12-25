"use server";

import { revalidatePath } from "next/cache";
import * as destinations from "@/features/backup/application/destinations";
import * as runs from "@/features/backup/application/runs";
import { db } from "@/infrastructure/db";
import { attempt, checked, type FormState, text } from "../../form-state";
import { requireUser } from "../../session";

async function done(work: () => Promise<void>, message: string) {
  return attempt(async () => {
    await work();
    revalidatePath("/backups");
    return { message };
  });
}

export async function backUpNow() {
  return done(async () => runs.requestRun(db(), (await requireUser()).scope), "Backup queued. It starts within a minute; reload to see the result.");
}

export async function savePlan(_: FormState, form: FormData) {
  return done(async () => runs.savePlan(db(), (await requireUser()).scope, {
    time: text(form, "time"), keepDaily: text(form, "keepDaily"), keepMonthly: text(form, "keepMonthly"),
  }), "Schedule saved.");
}

export async function saveS3(_: FormState, form: FormData) {
  return done(async () => destinations.saveS3(db(), (await requireUser()).scope, {
    endpoint: text(form, "endpoint"), region: text(form, "region"), bucket: text(form, "bucket"), prefix: text(form, "prefix"),
    accessKeyId: text(form, "accessKeyId"), secretAccessKey: text(form, "secretAccessKey"), enabled: checked(form, "enabled"),
  }), "S3 storage saved.");
}

export async function saveDrive(_: FormState, form: FormData) {
  return done(async () => destinations.saveDrive(db(), (await requireUser()).scope, {
    clientId: text(form, "clientId"), clientSecret: text(form, "clientSecret"), enabled: checked(form, "enabled"),
  }), "Google Drive saved.");
}
