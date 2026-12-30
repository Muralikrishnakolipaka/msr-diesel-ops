import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { Refused } from "@/features/identity/domain/access";
import { unexpected } from "./unexpected";
export async function recordResponse<T>(work:()=>Promise<T>){
  try{return Response.json({value:await work()},{headers:{"Cache-Control":"no-store"}});}
  catch(error){if(error instanceof z.ZodError)return Response.json({error:error.issues[0]?.message??"Check the form."},{status:400,headers:{"Cache-Control":"no-store"}});if(error instanceof Refused)return Response.json({error:error.message},{status:400,headers:{"Cache-Control":"no-store"}});unstable_rethrow(error);return Response.json({error:unexpected(error)},{status:500,headers:{"Cache-Control":"no-store"}});}
}
