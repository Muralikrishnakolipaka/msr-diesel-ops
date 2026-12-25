import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, requirePermission } from "@/features/identity/domain/access";
import { VEHICLE_TYPES } from "../domain/lists";

const label = z.string().trim().min(2, "Enter a name.").max(60);

export function listVehicleTypes(db: PrismaClient, actor: AccessScope) {
  if (!actor.permissions.has("list.manage")) requirePermission(actor, "report.view");
  return db.listItem.findMany({ where: { listKey: VEHICLE_TYPES }, orderBy: { label: "asc" } });
}

export async function addVehicleType(db: PrismaClient, actor: AccessScope, input: string) {
  requirePermission(actor, "list.manage");
  const data = { listKey: VEHICLE_TYPES, label: label.parse(input) };
  await db.$transaction(async (tx) => {
    const item = await tx.listItem.create({ data });
    await record(tx, { actor, action: "list.added", subjectType: "list_item", subjectId: String(item.id), after: data });
  });
}

/** Items are switched off, not removed: old reports still name them. */
export async function setVehicleTypeActive(db: PrismaClient, actor: AccessScope, id: number, active: boolean) {
  requirePermission(actor, "list.manage");
  await db.$transaction(async (tx) => {
    await tx.listItem.update({ where: { id, listKey: VEHICLE_TYPES }, data: { active } });
    await record(tx, { actor, action: "list.changed", subjectType: "list_item", subjectId: String(id), after: { active } });
  });
}
