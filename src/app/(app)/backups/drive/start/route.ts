import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { driveClient } from "@/features/backup/application/destinations";
import { db } from "@/infrastructure/db";
import { consentUrl } from "@/infrastructure/storage/drive";
import { requireUser } from "../../../../session";
import { back, redirectUri, STATE_COOKIE } from "../redirect-uri";

export async function GET() {
  const { scope } = await requireUser();
  try {
    const { clientId } = await driveClient(db(), scope);
    const state = randomUUID();
    const response = NextResponse.redirect(consentUrl(clientId, redirectUri(), state));
    response.cookies.set(STATE_COOKIE, state, {
      httpOnly: true, sameSite: "lax", secure: redirectUri().startsWith("https:"), path: "/backups/drive", maxAge: 600,
    });
    return response;
  } catch {
    return NextResponse.redirect(back("failed"));
  }
}
