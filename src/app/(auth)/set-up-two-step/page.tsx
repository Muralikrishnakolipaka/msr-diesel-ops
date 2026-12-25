import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { canSkipTwoStep, TWO_STEP_GRACE_DAYS, twoStepRequiredNow } from "@/features/identity/domain/two-step";
import { skipTwoStep } from "../actions";
import { currentUser } from "../../session";
import { SetUp } from "./set-up";

export const metadata: Metadata = { title: "Set up two-step sign-in" };

export default async function SetUpTwoStep() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.twoStepEnabled) redirect("/home");
  return (
    <>
      <h1>Set up two-step sign-in</h1>
      <SetUp />
      {canSkipTwoStep(user) && (
        <form action={skipTwoStep} className="form">
          <button className="button button--quiet">Skip for {TWO_STEP_GRACE_DAYS} days</button>
          <p className="hint">Until you set it up, your password alone protects this account.</p>
        </form>
      )}
      {!canSkipTwoStep(user) && !twoStepRequiredNow(user) && <p><Link href="/home">Not now</Link></p>}
    </>
  );
}
