import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { connectDrive, driveClient } from "@/features/backup/application/destinations";
import { db } from "@/infrastructure/db";
import { exchangeCode } from "@/infrastructure/storage/drive";
import { log } from "@/infrastructure/telemetry/log";
import { requireUser } from "../../../../session";
import { back, redirectUri, STATE_COOKIE } from "../redirect-uri";

export async function GET(request: NextRequest) {
  const { scope } = await requireUser();
  const query = request.nextUrl.searchParams;
  const [code, state] = [query.get("code"), query.get("state")];
  // The state proves this person started the connection, so nobody can attach their own Drive through a link.
  const expected = (await cookies()).get(STATE_COOKIE)?.value;
  let result = "failed";
  if (code && expected && state === expected) {
    try {
      const client = await driveClient(db(), scope);
      await connectDrive(db(), scope, await exchangeCode(client, code, redirectUri()));
      result = "connected";
    } catch (error) {
      log("error", `Drive connection failed: ${(error as Error).message}`);
    }
  }
  const response = NextResponse.redirect(back(result));
  response.cookies.delete({ name: STATE_COOKIE, path: "/backups/drive" });
  return response;
}
