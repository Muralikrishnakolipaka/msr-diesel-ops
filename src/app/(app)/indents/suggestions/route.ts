import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { recordResponse } from "@/app/record-response";
import { indentSuggestions } from "@/features/records/application/records";
export async function GET(request:Request){
  const q=new URL(request.url).searchParams;
  return recordResponse(async()=>indentSuggestions(db(),(await requireUser()).scope,q.get("site"),q.get("q")??"",q.get("page")??1));
}
