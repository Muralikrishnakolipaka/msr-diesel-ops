import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { recordResponse } from "@/app/record-response";
import { indentSuggestions } from "@/features/records/application/records";
export async function GET(request:Request){return recordResponse(async()=>indentSuggestions(db(),(await requireUser()).scope,new URL(request.url).searchParams.get("q")??""));}
