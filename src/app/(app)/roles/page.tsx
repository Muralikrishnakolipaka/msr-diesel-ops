import type { Metadata } from "next";
import { ActionForm } from "@/components/app/action-form";
import { listRoles } from "@/features/identity/application/roles";
import { ADMINISTRATOR, ALL_PERMISSIONS, PERMISSIONS, isPaymentUser } from "@/features/identity/domain/permissions";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { storeRole } from "../actions";

export const metadata: Metadata = { title: "Roles" };

function RoleFields({ name, held, locked }: { name?: string; held: string[]; locked?: boolean }) {
  return (
    <>
      <label>
        Role name
        <input name="name" defaultValue={name} readOnly={locked} required />
      </label>
      <fieldset>
        <legend>What this role can do</legend>
        {ALL_PERMISSIONS.map((permission) => (
          <label key={permission} className="check">
            <input type="checkbox" name="permissions" value={permission} defaultChecked={held.includes(permission)} />
            {PERMISSIONS[permission]}
          </label>
        ))}
      </fieldset>
    </>
  );
}

export default async function Roles() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("role.manage")) return <h1>Not available to your role</h1>;
  const roles = await listRoles(db(), scope);

  return (
    <>
      <h1>Roles</h1>
      <details className="panel">
        <summary>Add a role</summary>
        <ActionForm action={storeRole.bind(null, null)} submit="Add role">
          <RoleFields held={[]} />
        </ActionForm>
      </details>
      {roles.map((role) => (
        <details key={role.id} className="panel">
          <summary>
            <strong>{role.name}</strong>
            <span>{role._count.users} {role._count.users === 1 ? "user" : "users"}</span>
          </summary>
          {role.name === ADMINISTRATOR ? (
            <p>Always has every permission.</p>
          ) : isPaymentUser(role.name) ? (
            <p>Fixed role: enter and view payments, download Excel and PDF. No access to other modules.</p>
          ) : (
            <ActionForm action={storeRole.bind(null, role.id)} submit="Save role">
              <RoleFields name={role.name} held={role.permissions.map((p) => p.permission)} locked={role.isSystem} />
            </ActionForm>
          )}
        </details>
      ))}
    </>
  );
}
