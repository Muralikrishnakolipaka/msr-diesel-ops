import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { listVehicleTypes } from "@/features/operations/application/lists";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { addType, setTypeActive } from "./actions";

export const metadata: Metadata = { title: "Vehicle types" };

export default async function Lists() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("list.manage")) return <h1>Not available to your role</h1>;
  const types = await listVehicleTypes(db(), scope);
  return (
    <>
      <h1>Vehicle types</h1>
      <div className="card">
        <ActionForm action={addType} submit="Add">
          <label>New type<input name="label" required maxLength={60} autoComplete="off" /></label>
        </ActionForm>
      </div>
      <ul className="rows">
        {types.map((type) => (
          <li key={type.id}>
            <span>{type.label}{type.active ? "" : " (not offered)"}</span>
            <ActionForm action={setTypeActive.bind(null, type.id, !type.active)} submit={type.active ? "Stop offering" : "Offer again"} quiet />
          </li>
        ))}
      </ul>
    </>
  );
}
