import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";

export interface FormState {
  error?: string;
  message?: string;
  /** Shown once, never stored in readable form. */
  secret?: string;
}

/** Turns expected failures into a sentence for the form; anything else stays an error. */
export async function attempt(work: () => Promise<FormState>): Promise<FormState> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Refused) return { error: error.message };
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      const line = issue?.path[0] === "lines" && typeof issue.path[1] === "number" ? `Line ${issue.path[1] + 1}: ` : "";
      return { error: line + (issue?.message ?? "Check the form.") };
    }
    if ((error as { code?: string }).code === "P2002") return { error: "That name or code is already in use." };
    throw error;
  }
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? "");
export const checked = (form: FormData, name: string) => form.get(name) === "on";
