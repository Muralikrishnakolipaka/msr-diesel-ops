import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { recordResponse } from "@/app/record-response";
import { serviceChoices } from "@/features/records/application/records";
export async function GET(request:Request){const q=new URL(request.url).searchParams;return recordResponse(async()=>serviceChoices(db(),(await requireUser()).scope,Number(q.get("site")),q.get("date")??""));}
