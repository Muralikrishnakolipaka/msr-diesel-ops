import { getLogo } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";

export async function GET() {
  const logo = await getLogo(db());
  // Relative, so it stays on whichever address the person typed; the page only loads images from its own.
  if (!logo) return new Response(null, { status: 302, headers: { Location: "/images/msr-logo.png" } });
  return new Response(new Uint8Array(logo), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" } });
}
