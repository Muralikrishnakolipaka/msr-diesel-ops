"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { decidePayment, discardDraft, readNotifications, removeInvoice, saveDrafts, submitPayments, type PaymentVersion } from "@/features/payments/application/payments";
import type { DecisionInput, SaveInput, SubmitInput } from "@/features/payments/application/input";
import { db } from "@/infrastructure/db";
import { requireUser } from "@/app/session";
import { unexpected } from "@/app/unexpected";

type Reply<T> = { value: T; error?: never } | { error: string; value?: never };
async function perform<T>(work: () => Promise<T>): Promise<Reply<T>> {
  try {
    const value=await work();
    revalidatePath("/payments", "layout");
    return {value};
  } catch (error) {
    if (error instanceof Refused) return {error:error.message};
    if (error instanceof z.ZodError) return {error:error.issues[0]?.message??"Check the form."};
    unstable_rethrow(error);
    return {error:unexpected(error)};
  }
}
export async function savePaymentDrafts(input: SaveInput): Promise<Reply<PaymentVersion[]>> {
  return perform(async()=>saveDrafts(db(),(await requireUser()).scope,input));
}
export async function submitPaymentRows(input: SubmitInput) {
  return perform(async()=>submitPayments(db(),(await requireUser()).scope,input));
}
export async function decide(input: DecisionInput) {
  return perform(async()=>{await decidePayment(db(),(await requireUser()).scope,input);return true;});
}
export async function discard(input: {id:string;version:number}) {
  return perform(async()=>{await discardDraft(db(),(await requireUser()).scope,input);return true;});
}
export async function removePaymentInvoice(input:{id:string;version:number}) {
  return perform(async()=>removeInvoice(db(),(await requireUser()).scope,input));
}
export async function markNotifications() {
  return perform(async()=>{await readNotifications(db(),(await requireUser()).scope);return true;});
}
