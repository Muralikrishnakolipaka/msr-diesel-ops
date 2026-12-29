// The only place stock figures are written.
import type { Prisma } from "@/generated/prisma/client";
import { Refused } from "@/features/identity/domain/access";
import { chainStock, sum } from "../domain/report";

export type Tx = Prisma.TransactionClient;

/** Holds the site until the transaction ends, so two saves cannot work from the same figures. */
export async function lockSite(tx: Tx, siteId: number) {
  await tx.$queryRaw`SELECT id FROM site WHERE id = ${siteId} FOR UPDATE`;
}

/** Recomputes used, adjustment, opening and closing for every live report of a locked site. */
export async function recalculate(tx: Tx, siteId: number) {
  const site = await tx.site.findUniqueOrThrow({ where: { id: siteId } });
  const reports = await tx.dailyReport.findMany({
    where: { siteId, deletedAt: null },
    orderBy: { reportDate: "asc" },
    include: { lines: { where: { deletedAt: null }, select: { litres: true } }, adjustments: { select: { litres: true } } },
  });
  const days = chainStock(
    Number(site.openingLitres ?? 0),
    reports.map((r) => ({
      date: r.reportDate.toISOString().slice(0, 10),
      received: Number(r.received),
      used: sum(r.lines.map((l) => Number(l.litres))),
      adjustment: sum(r.adjustments.map((a) => Number(a.litres))),
      openingTyped: r.openingTyped === null ? null : Number(r.openingTyped),
      usedTyped: r.usedTyped === null ? null : Number(r.usedTyped),
      closingTyped: r.balanceTyped === null ? null : Number(r.balanceTyped),
    })),
  );

  const short = days.find((day) => day.closing < 0);
  if (short) {
    throw new Refused(`This would leave ${short.date} ${-short.closing} litres below zero. Check the litres, or the diesel received.`);
  }

  for (const [index, day] of days.entries()) {
    const stored = reports[index];
    const figures = { used: day.used, adjustment: day.adjustment, opening: day.opening, closing: day.closing };
    if (Object.entries(figures).every(([key, value]) => Number(stored[key as keyof typeof figures]) === value)) continue;
    await tx.dailyReport.update({ where: { id: stored.id }, data: figures });
  }
}
