import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { loadActor } from "@/features/identity/application/actor";
import { keepSignedIn } from "@/features/identity/application/sessions";
import { twoStepRequiredNow } from "@/features/identity/domain/two-step";
import { auth } from "@/infrastructure/auth";
import { db } from "@/infrastructure/db";

// Background reads (such as pending-review polling) must not keep an idle session signed in.
export const currentUser = cache(async (countAsActivity = true) => {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await loadActor(db(), session.user.id);
  if (user && countAsActivity) await keepSignedIn(db(), session.session);
  return user;
});

/** Signed in, password changed, and two-step set up or still within its grace period. Every page and action behind sign-in starts here. */
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (user.mustChangePassword) redirect("/change-password");
  if (twoStepRequiredNow(user)) redirect("/set-up-two-step");
  return user;
}
