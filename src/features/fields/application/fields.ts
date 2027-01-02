import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { checkCustom, type CustomValues, ENTITIES, type Entity, FIELD_TYPES, type FieldDefinition, type FieldType } from "../domain/custom";

const fieldInput = z
  .object({
    entity: z.enum(Object.keys(ENTITIES) as [Entity, ...Entity[]]),
    label: z.string().trim().min(2, "Enter the field's name.").max(60),
    type: z.enum(Object.keys(FIELD_TYPES) as [FieldType, ...FieldType[]]),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1).max(60)).max(50),
  })
  .refine((f) => f.type !== "choice" || f.options.length >= 2, "Give at least two choices, one per line.");

/** Definitions shape every form, so anyone signed in may read them. */
export async function listFields(db: PrismaClient | Prisma.TransactionClient): Promise<FieldDefinition[]> {
  const fields = await db.fieldDefinition.findMany({ orderBy: { id: "asc" } });
  return fields.map((f) => ({ ...f, options: Array.isArray(f.options) ? f.options.map(String) : [] }));
}

export async function addField(db: PrismaClient, actor: AccessScope, input: z.input<typeof fieldInput>) {
  requirePermission(actor, "field.manage");
  const data = fieldInput.parse(input);
  await db.$transaction(async (tx) => {
    const field = await tx.fieldDefinition.create({ data });
    await record(tx, { actor, action: "field.added", subjectType: "field", subjectId: String(field.id), after: data });
  });
}

/** A field can be made optional or retired, never deleted: its values stay on old records. */
export async function changeField(db: PrismaClient, actor: AccessScope, id: number, change: { required: boolean; archived: boolean }) {
  requirePermission(actor, "field.manage");
  const data = { required: change.required, archived: change.archived };
  await db.$transaction(async (tx) => {
    const { label, required, archived } = await tx.fieldDefinition.findUniqueOrThrow({ where: { id } });
    await tx.fieldDefinition.update({ where: { id }, data });
    await record(tx, { actor, action: "field.changed", subjectType: "field", subjectId: String(id), subjectName: label, before: { required, archived }, after: data });
  });
}

export function customFor(fields: readonly FieldDefinition[], entity: Entity, given: CustomValues, stored: unknown, where = ""): CustomValues {
  const { values, problem } = checkCustom(fields.filter((f) => f.entity === entity), given, (stored ?? {}) as CustomValues);
  if (problem) throw new Refused(where + problem);
  return values;
}
