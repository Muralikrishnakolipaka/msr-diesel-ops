import { listFields } from "@/features/fields/application/fields";
import type { AccessScope } from "@/features/identity/domain/access";
import { listItems } from "@/features/operations/application/lists";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";

/** Everything the machine forms offer. */
export async function assetChoices(scope: AccessScope) {
  const [types, statuses, reasons, fields, sites] = await Promise.all([
    listItems(db(), scope, "vehicle_type"),
    listItems(db(), scope, "machine_status"),
    listItems(db(), scope, "breakdown_reason"),
    listFields(db()),
    listSites(db(), scope),
  ]);
  return { types, statuses, reasons, fields, sites };
}
