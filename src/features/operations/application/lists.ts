import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { isListKey, type ListKey } from "../domain/lists";

const label = z.string().trim().min(2, "Enter a name.").max(60);

export function listItems(db: PrismaClient, actor: AccessScope, listKey: ListKey) {
  if (!(["list.manage", "report.view", "asset.view"] as const).some((p) => actor.permissions.has(p))) throw new Refused();
  return db.listItem.findMany({ where: { listKey }, orderBy: { label: "asc" } });
}

export async function addListItem(db: PrismaClient, actor: AccessScope, listKey: string, input: string) {
  requirePermission(actor, "list.manage");
  if (!isListKey(listKey)) throw new Refused("Unknown list.");
  const data = { listKey, label: label.parse(input) };
  await db.$transaction(async (tx) => {
    const item = await tx.listItem.create({ data });
    await record(tx, { actor, action: "list.added", subjectType: "list_item", subjectId: String(item.id), after: data });
  });
}

/** Items are switched off, not removed: old records still name them. */
export async function setListItemActive(db: PrismaClient, actor: AccessScope, id: number, active: boolean) {
  requirePermission(actor, "list.manage");
  await db.$transaction(async (tx) => {
    const { label, active: before } = await tx.listItem.findUniqueOrThrow({ where: { id } });
    await tx.listItem.update({ where: { id }, data: { active } });
    await record(tx, { actor, action: "list.changed", subjectType: "list_item", subjectId: String(id), subjectName: label, before: { active: before }, after: { active } });
  });
}
