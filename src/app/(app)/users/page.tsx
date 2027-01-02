import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { listRoles } from "@/features/identity/application/roles";
import { listArchivedUsers, listUsers } from "@/features/identity/application/users";
import { ADMINISTRATOR, effectivePermissions } from "@/features/identity/domain/permissions";
import { coversPermissions } from "@/features/identity/domain/access";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { addUser, editUser, resetPassword, resetTwoStep, setActive, deleteUser } from "../actions";
import { UserForm } from "./user-fields";
import { ArchivedUsers } from "./archived-users";
import { hasSiteAssignment } from "@/features/identity/domain/site-assignment";

export const metadata: Metadata = { title: "Users" };

export default async function Users() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("user.manage")) return <h1>Not available to your role</h1>;
  const isAdmin = scope.roleName === ADMINISTRATOR;
  const [people, allRoles, sites, archived] = await Promise.all([
    listUsers(db(), scope), listRoles(db(), scope), listSites(db(), scope), isAdmin ? listArchivedUsers(db(), scope) : [],
  ]);
  const roles = allRoles.filter((role) => coversPermissions(scope, effectivePermissions(role.name, role.permissions.map((p) => p.permission))));
  const choices = { roles: roles.map(({id, name})=>({id, name})), sites: sites.map(({id, name})=>({id, name})), canGiveAllSites: scope.sites === "all" };

  return (
    <>
      <h1>Users</h1>
      <details className="panel">
        <summary>Add a user</summary>
        <UserForm {...choices} action={addUser} submit="Add user" />
      </details>

      {people.map((person) => {
        const needsSites = !hasSiteAssignment(person.allSites, person.sites);
        const needsPassword = person.accounts.length === 0;
        const assignment = {name: person.name, roleId: person.roleId, allSites: person.allSites, sites: person.sites.map(({siteId})=>({siteId}))};
        return (
        <details key={person.id} className="panel">
          <summary>
            <strong>{person.name}</strong>
            <span>{person.phoneNumber} · {person.role.name}{person.active ? "" : " · deactivated"}{needsSites || needsPassword ? " · Needs setup" : ""}</span>
          </summary>
          {needsSites && <p className="flags">No sites assigned. Select sites below and save changes before the user can sign in.</p>}
          {needsPassword && <p className="flags">No password set. After assigning sites, reset the password to complete setup.</p>}
          <UserForm {...choices} user={assignment} action={editUser.bind(null, person.id)} submit="Save changes" />
          <div className="panel__actions">
            <ActionForm action={resetPassword.bind(null, person.id)} submit="Reset password" quiet />
            <ActionForm action={resetTwoStep.bind(null, person.id)} submit="Reset two-step sign-in" quiet />
            <ActionForm action={setActive.bind(null, person.id, !person.active)} submit={person.active ? "Deactivate" : "Activate"} quiet />
            {scope.roleName === ADMINISTRATOR && person.id !== scope.userId && (
              <ActionForm action={deleteUser.bind(null, person.id)} submit="Delete user" danger confirm={`Delete ${person.name}? They will be signed out and cannot sign in unless an administrator explicitly restores their account. Their payment records, reports and historical activity will be retained.`} />
            )}
          </div>
        </details>
      ); })}
      {isAdmin && <ArchivedUsers choices={choices} people={archived.map(person => ({
        id: person.id, name: person.name, roleId: person.roleId, roleName: person.role.name, phoneNumber: person.phoneNumber,
        allSites: person.allSites, sites: person.sites.map(({siteId})=>({siteId})),
      }))} />}
    </>
  );
}
