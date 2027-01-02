"use server";

import { checkLog, type LogCheck } from "@/features/audit/application/seal";
import { db } from "@/infrastructure/db";
import { attempt, type FormState, text } from "../../form-state";
import { requireUser } from "../../session";

export interface CheckState extends FormState {
  result?: LogCheck;
}

export async function checkActivity(_: CheckState, form: FormData): Promise<CheckState> {
  let result: LogCheck | undefined;
  const state = await attempt(async () => {
    result = await checkLog(db(), (await requireUser()).scope, text(form, "noted"));
    return {};
  });
  return { ...state, result };
}
