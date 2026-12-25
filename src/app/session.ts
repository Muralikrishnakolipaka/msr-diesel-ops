import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { loadActor } from "@/features/identity/application/actor";
import { twoStepRequiredNow } from "@/features/identity/domain/two-step";
import { auth } from "@/infrastructure/auth";
import { db } from "@/infrastructure/db";

export const currentUser = cache(async () => {
  const session = await auth().api.getSession({ headers: await headers() });
  return session ? loadActor(db(), session.user.id) : null;
});

/** Signed in, password changed, and two-step set up or still within its grace period. Every page and action behind sign-in starts here. */
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (user.mustChangePassword) redirect("/change-password");
  if (twoStepRequiredNow(user)) redirect("/set-up-two-step");
  return user;
}
