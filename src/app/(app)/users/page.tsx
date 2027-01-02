import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { listRoles } from "@/features/identity/application/roles";
import { listUsers } from "@/features/identity/application/users";
import { ADMINISTRATOR, effectivePermissions } from "@/features/identity/domain/permissions";
import { coversPermissions } from "@/features/identity/domain/access";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { addUser, editUser, resetPassword, resetTwoStep, setActive, deleteUser } from "../actions";
import { UserFields } from "./user-fields";

export const metadata: Metadata = { title: "Users" };

export default async function Users() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("user.manage")) return <h1>Not available to your role</h1>;
  const [people, allRoles, sites] = await Promise.all([listUsers(db(), scope), listRoles(db(), scope), listSites(db(), scope)]);
  const roles = allRoles.filter((role) => coversPermissions(scope, effectivePermissions(role.name, role.permissions.map((p) => p.permission))));
  const choices = { roles, sites, canGiveAllSites: scope.sites === "all" };

  return (
    <>
      <h1>Users</h1>
      <details className="panel">
        <summary>Add a user</summary>
        <ActionForm action={addUser} submit="Add user">
          <label>
            Mobile number
            <input name="mobile" type="tel" inputMode="numeric" required autoComplete="off" />
          </label>
          <UserFields {...choices} />
        </ActionForm>
      </details>

      {people.map((person) => (
        <details key={person.id} className="panel">
          <summary>
            <strong>{person.name}</strong>
            <span>{person.phoneNumber} · {person.role.name}{person.active ? "" : " · deactivated"}</span>
          </summary>
          <ActionForm action={editUser.bind(null, person.id)} submit="Save changes">
            <UserFields {...choices} user={person} />
          </ActionForm>
          <div className="panel__actions">
            <ActionForm action={resetPassword.bind(null, person.id)} submit="Reset password" quiet />
            <ActionForm action={resetTwoStep.bind(null, person.id)} submit="Reset two-step sign-in" quiet />
            <ActionForm action={setActive.bind(null, person.id, !person.active)} submit={person.active ? "Deactivate" : "Activate"} quiet />
            {scope.roleName === ADMINISTRATOR && person.id !== scope.userId && (
              <ActionForm action={deleteUser.bind(null, person.id)} submit="Delete user" danger confirm={`Delete ${person.name}? They will be signed out and cannot sign in again. Their payment records, reports and historical activity will be retained.`} />
            )}
          </div>
        </details>
      ))}
    </>
  );
}
