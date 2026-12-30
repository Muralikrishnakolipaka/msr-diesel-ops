import { z } from "zod";
import { requireUser } from "@/app/session";
import { db } from "@/infrastructure/db";
import { recordResponse } from "@/app/record-response";
import { listServices } from "@/features/records/application/records";
export async function GET(request:Request){const q=new URL(request.url).searchParams;return recordResponse(async()=>listServices(db(),(await requireUser()).scope,{vehicle:z.coerce.number().int().positive().parse(q.get("asset"))}));}
