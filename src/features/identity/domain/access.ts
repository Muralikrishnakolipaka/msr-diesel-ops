import type { Origin } from "@/features/audit/domain/device";
import type { Permission } from "./permissions";

/** Who is acting, what they may do and where. Every use case receives one. */
export interface AccessScope {
  userId: string;
  userName: string;
  /** Set from the authenticated account, never from a form. */
  roleName?: string;
  permissions: ReadonlySet<Permission>;
  sites: "all" | readonly number[];
  /** Where the request came from, for the activity log. Never used to decide anything. */
  origin?: Origin;
}

export class Refused extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
  }
}

export function requirePermission(actor: AccessScope, permission: Permission): void {
  if (!actor.permissions.has(permission)) throw new Refused();
}

/** Nobody may hand out, or take control of, more than they hold themselves. */
export function coversPermissions(actor: AccessScope, permissions: Iterable<string>): boolean {
  return [...permissions].every((p) => actor.permissions.has(p as Permission));
}

export function coversSites(actor: AccessScope, sites: "all" | readonly number[]): boolean {
  if (actor.sites === "all") return true;
  if (sites === "all") return false;
  const own = actor.sites;
  return sites.every((id) => own.includes(id));
}
