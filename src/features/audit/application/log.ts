import type { PrismaClient } from "@/generated/prisma/client";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import { isDate } from "@/features/operations/domain/report";

export const PAGE_SIZE = 25;

export interface ActivityFilter {
  from?: string;
  to?: string;
  actorId?: string;
  action?: string;
  siteId?: number;
  page?: number;
}

/** Someone limited to some sites sees only entries belonging to those sites. */
function visibleSites(actor: AccessScope, siteId?: number) {
  if (siteId) {
    if (!coversSites(actor, [siteId])) throw new Refused("That site is not yours.");
    return siteId;
  }
  return actor.sites === "all" ? undefined : { in: [...actor.sites] };
}

const instant = (date: string | undefined, time: string) => (date && isDate(date) ? new Date(`${date}T${time}+05:30`) : undefined);

export async function listActivity(db: PrismaClient, actor: AccessScope, filter: ActivityFilter) {
  requirePermission(actor, "audit.view");
  const page = Math.max(1, Math.trunc(filter.page || 1));
  const entries = await db.auditLog.findMany({
    where: {
      siteId: visibleSites(actor, filter.siteId),
      actorId: filter.actorId,
      action: filter.action,
      at: { gte: instant(filter.from, "00:00:00"), lte: instant(filter.to, "23:59:59.999") },
    },
    orderBy: { id: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE + 1,
  });
  return { entries: entries.slice(0, PAGE_SIZE), page, more: entries.length > PAGE_SIZE };
}

/** The choices offered by the filters, from what the viewer may see. */
export async function activityChoices(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "audit.view");
  const where = { siteId: visibleSites(actor) };
  const [actions, people] = await Promise.all([
    db.auditLog.groupBy({ by: ["action"], where, orderBy: { action: "asc" } }),
    db.auditLog.groupBy({ by: ["actorId", "actorName"], where: { ...where, actorId: { not: null } }, orderBy: { actorName: "asc" } }),
  ]);
  return {
    actions: actions.map((a) => a.action),
    people: [...new Map(people.map((p) => [p.actorId!, p.actorName]))].map(([id, name]) => ({ id, name })),
  };
}
