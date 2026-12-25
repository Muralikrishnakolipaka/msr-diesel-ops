import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";

export const siteInput = z.object({
  name: z.string().trim().min(2, "Enter the site name.").max(80),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,12}$/, "Use 2 to 12 letters or numbers."),
});

/** Only the sites inside the actor's scope. */
export function listSites(db: PrismaClient, actor: AccessScope) {
  return db.site.findMany({
    where: actor.sites === "all" ? {} : { id: { in: [...actor.sites] } },
    orderBy: { name: "asc" },
  });
}

export async function createSite(db: PrismaClient, actor: AccessScope, input: z.input<typeof siteInput>) {
  requirePermission(actor, "site.manage");
  if (actor.sites !== "all") throw new Refused("Only someone with access to all sites can add one.");
  const data = siteInput.parse(input);
  return db.$transaction(async (tx) => {
    const site = await tx.site.create({ data });
    await record(tx, { actor, action: "site.created", subjectType: "site", subjectId: String(site.id), siteId: site.id, after: data });
    return site;
  });
}

export async function updateSite(db: PrismaClient, actor: AccessScope, id: number, input: z.input<typeof siteInput> & { active: boolean }) {
  requirePermission(actor, "site.manage");
  if (actor.sites !== "all" && !actor.sites.includes(id)) throw new Refused();
  const data = { ...siteInput.parse(input), active: input.active };
  await db.$transaction(async (tx) => {
    const { name, code, active } = await tx.site.findUniqueOrThrow({ where: { id } });
    await tx.site.update({ where: { id }, data });
    await record(tx, { actor, action: "site.updated", subjectType: "site", subjectId: String(id), siteId: id, before: { name, code, active }, after: data });
  });
}
