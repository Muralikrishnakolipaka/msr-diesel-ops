import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { unexpected } from "./unexpected";

export interface FormState {
  error?: string;
  message?: string;
  /** Shown once, never stored in readable form. */
  secret?: string;
}

/** Turns a failure into a sentence for the form. What was not expected is logged under a reference. */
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
    // Redirects and "not found" are thrown by Next.js and must reach it.
    unstable_rethrow(error);
    return { error: unexpected(error) };
  }
}

export const text = (form: FormData, name: string) => String(form.get(name) ?? "");
export const checked = (form: FormData, name: string) => form.get(name) === "on";
