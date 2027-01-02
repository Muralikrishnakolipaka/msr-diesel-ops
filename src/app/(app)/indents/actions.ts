"use server";
import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { createIndents, confirmIndent, editIndent, deleteIndent } from "@/features/records/application/records";
import { Refused } from "@/features/identity/domain/access";
import { unexpected } from "@/app/unexpected";
async function perform(work:()=>Promise<unknown>){try{await work();revalidatePath("/indents");return {ok:true};}catch(e){if(e instanceof z.ZodError)return {error:e.issues[0]?.message??"Check the form."};if(e instanceof Refused)return {error:e.message};unstable_rethrow(e);return {error:unexpected(e)};}}
export async function saveIndents(raw:unknown){return perform(async()=>createIndents(db(),(await requireUser()).scope,raw));}
export async function purchaseIndent(raw:unknown){return perform(async()=>confirmIndent(db(),(await requireUser()).scope,raw));}
export async function correctIndent(raw:unknown){return perform(async()=>editIndent(db(),(await requireUser()).scope,raw));}
export async function removeIndent(raw:unknown){return perform(async()=>deleteIndent(db(),(await requireUser()).scope,raw));}
