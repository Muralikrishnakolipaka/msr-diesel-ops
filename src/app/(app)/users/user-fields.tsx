"use client";

import { useState } from "react";
import { SITE_MANAGER } from "@/features/identity/domain/permissions";

interface Props {
  roles: { id: number; name: string }[];
  sites: { id: number; name: string }[];
  user?: { name: string; roleId: number; allSites: boolean; sites: { siteId: number }[] };
  canGiveAllSites: boolean;
}

export function UserFields({ roles, sites, user, canGiveAllSites }: Props) {
  const [roleId, setRoleId] = useState(user?.roleId ?? "");
  const siteManager = roles.some((role) => role.id === Number(roleId) && role.name === SITE_MANAGER);
  return (
    <>
      <label>
        Name
        <input name="name" defaultValue={user?.name} required autoComplete="off" />
      </label>
      <label>
        Role
        <select name="roleId" value={roleId} onChange={(event) => setRoleId(event.target.value === "" ? "" : Number(event.target.value))} required>
          <option value="" disabled>Choose a role</option>
          {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>Sites</legend>
        {canGiveAllSites && !siteManager && (
          <label className="check"><input type="checkbox" name="allSites" defaultChecked={user?.allSites} />All sites</label>
        )}
        {siteManager && <p className="hint">Choose the site or sites this manager may access.</p>}
        {sites.map((site) => (
          <label key={site.id} className="check">
            <input type="checkbox" name="siteIds" value={site.id} defaultChecked={user?.sites.some((s) => s.siteId === site.id)} />
            {site.name}
          </label>
        ))}
      </fieldset>
    </>
  );
}
