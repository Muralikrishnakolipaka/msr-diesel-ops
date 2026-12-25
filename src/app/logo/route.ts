import { getLogo } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";

export async function GET(request: Request) {
  const logo = await getLogo(db());
  if (!logo) return Response.redirect(new URL("/images/msr-logo.png", process.env.BETTER_AUTH_URL ?? request.url));
  return new Response(new Uint8Array(logo), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" } });
}
