import { currentUser } from "@/app/session";
import { twoStepRequiredNow } from "@/features/identity/domain/two-step";
import { waitingForCheck } from "@/features/operations/application/overview";
import { db } from "@/infrastructure/db";

const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const user = await currentUser(false);
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401, headers });
  if (user.mustChangePassword || twoStepRequiredNow(user) || !user.scope.permissions.has("report.verify") || !user.scope.permissions.has("report.view")) {
    return Response.json({ error: "Not available to your role" }, { status: 403, headers });
  }
  // All submitted, non-deleted reports within this actor's site scope, including closed sites and earlier dates.
  const pending = (await waitingForCheck(db(), user.scope)).map(({ id, siteId, site, date, submittedBy, submittedAt }) => ({
    id, siteId, site, date, submittedBy, submittedAt,
  }));
  return Response.json({ pending }, { headers });
}
