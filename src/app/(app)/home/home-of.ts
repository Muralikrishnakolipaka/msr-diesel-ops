import { isPaymentUser } from "@/features/identity/domain/permissions";
import type { AccessScope } from "@/features/identity/domain/access";
import { isSupervisor } from "@/features/operations/application/reports";

/** Where someone starts: whoever enters the day gets their sites, everyone else who may see figures gets Analytics. */
export function homeOf(scope: AccessScope): "/home" | "/analytics" | "/payments" {
  if (isPaymentUser(scope.roleName)) return "/payments";
  if (isSupervisor(scope) && scope.permissions.has("report.create")) return "/home";
  return scope.permissions.has("dashboard.view") || scope.permissions.has("payment.view") ? "/analytics" : "/home";
}
