import type { Metadata } from "next";
import { requireUser } from "../../../session";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import machines" };

export default async function Import() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("asset.manage") || scope.sites !== "all") return <h1>Not available to your role</h1>;
  return (
    <>
      <h1>Import the register</h1>
      <p>Choose the file, preview it, then import. Nothing is written until you press Import.</p>
      <ImportForm />
    </>
  );
}
