import type { Metadata } from "next";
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
    </>
  );
}
