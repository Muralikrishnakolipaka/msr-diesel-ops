import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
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
      <p className="hint">Two-step sign-in is optional. You can continue using your password.</p>
      <p><Link href="/home">Not now</Link></p>
    </>
  );
}
