import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { loadActor } from "@/features/identity/application/actor";
import { keepSignedIn } from "@/features/identity/application/sessions";
import { auth } from "@/infrastructure/auth";
import { requestOrigin } from "./origin";
import { db } from "@/infrastructure/db";

// Background reads (such as pending-review polling) must not keep an idle session signed in.
export const currentUser = cache(async (countAsActivity = true) => {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await loadActor(db(), session.user.id);
  if (!user) return null;
  if (countAsActivity) await keepSignedIn(db(), session.session);
  user.scope.origin = await requestOrigin();
  return user;
});

/** Only for what belongs to one sign-in, such as the device its alerts go to. */
export async function currentSessionId() {
  const session = await auth().api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in");
  return session.session.id;
}

/** Signed in with a changed password. Optional two-step sign-in is enforced by the auth provider for enrolled accounts. */
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (user.mustChangePassword) redirect("/change-password");
  return user;
}
