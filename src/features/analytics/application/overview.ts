/** The first screen for everyone who runs the business: where things stand and what needs doing. */
import type { PrismaClient } from "@/generated/prisma/client";
import { type AccessScope, coversSites, Refused } from "@/features/identity/domain/access";
import { waitingForCheck } from "@/features/operations/application/overview";
import { pendingRequests } from "@/features/operations/application/requests";
import { addDays, sum, today } from "@/features/operations/domain/report";
import { listAssets } from "@/features/plant/application/assets";
import { dueDocuments } from "@/features/plant/domain/expiry";
import { getSettings } from "@/features/settings/application/settings";
import { datesIn, expectedDays } from "../domain/days";
import { change, previousRange, ratio } from "../domain/stats";
import { issueLines, type Range, reportDays } from "./data";
import { siteStarts } from "./day-reports";
import { stockOutlook } from "./insights";

export async function dailyOverview(db: PrismaClient, actor: AccessScope, range: Range, now = today()) {
  const earlier = { ...previousRange(range.from, range.to), siteId: range.siteId };
  const [sites, days, before, lines, outlook, todays] = await Promise.all([
    siteStarts(db, actor, range.siteId), reportDays(db, actor, range), reportDays(db, actor, earlier), issueLines(db, actor, range),
    stockOutlook(db, actor, range.siteId, now), reportDays(db, actor, { from: now, to: now, siteId: range.siteId }),
  ]);

  const dates = datesIn(range.from, range.to < now ? range.to : now);
  const onDay = Map.groupBy(days, (d) => d.date);
  const linesOn = Map.groupBy(lines, (l) => l.date);
  const expected = expectedDays(sites, range.from, range.to, now);
  const sent = new Set(days.filter((d) => d.status !== "draft").map((d) => `${d.siteId}/${d.date}`));
  const isIn = (e: { siteId: number; date: string }) => sent.has(`${e.siteId}/${e.date}`);
  const expectedOn = Map.groupBy(expected, (e) => e.date);
  const share = (list: typeof expected) => (list.length ? Math.round((list.filter(isIn).length / list.length) * 100) : null);

  const status = new Map(todays.map((r) => [r.siteId, r.status]));
  const linesAt = Map.groupBy(lines, (l) => l.siteId);
  const board = sites.map((s) => {
    const own = days.filter((d) => d.siteId === s.id);
    const stock = outlook.find((o) => o.siteId === s.id);
    const measured = (linesAt.get(s.id) ?? []).filter((l) => !l.crusherRole && l.meterUnit === "hours" && (l.run ?? 0) > 0);
    return {
      id: s.id, name: s.name, status: status.get(s.id) ?? null, left: stock?.left ?? null, asOf: stock?.asOf ?? null, cover: stock?.runOut?.cover ?? null, orderBy: stock?.runOut?.orderBy ?? null,
      used: own.length ? sum(own.map((d) => d.used)) : null, perHour: ratio(sum(measured.map((l) => l.litres)), sum(measured.map((l) => l.run))),
      reporting: share(expected.filter((e) => e.siteId === s.id)),
    };
  });

  const total = (list: typeof days, key: "received" | "used") => (list.length ? sum(list.map((d) => d[key])) : null);
  const used = total(days, "used");
  const received = total(days, "received");
  const covers = outlook.filter((o) => o.runOut).sort((a, b) => a.runOut!.cover - b.runOut!.cover);
  return {
    today: now,
    sites: board,
    reportedToday: board.filter((s) => s.status === "submitted" || s.status === "verified").length,
    left: outlook.length ? sum(outlook.map((o) => o.left)) : null,
    lowest: covers.length ? { site: covers[0].site, cover: covers[0].runOut!.cover } : null,
    used: { value: used, change: change(used, total(before, "used")) },
    received: { value: received, change: change(received, total(before, "received")) },
    orderNow: outlook.filter((o) => o.runOut && o.runOut.orderBy <= now).length,
    unusual: outlook.filter((o) => o.unusual && o.unusual.date >= addDays(now, -2)).length,
    reporting: { percent: share(expected), missing: expected.filter((e) => !isIn(e)).length, expected: expected.length, days: dates.slice(-14).map((date) => ({ date, percent: share(expectedOn.get(date) ?? []) })) },
    days: dates.map((date) => {
      const own = onDay.get(date) ?? [];
      const issued = linesOn.get(date) ?? [];
      return {
        date, received: sum(own.map((d) => d.received)), used: sum(own.map((d) => d.used)),
        tonnage: sum(issued.map((l) => l.tonnage)) || sum(own.map((d) => d.tonnage)), trips: sum(issued.map((l) => l.trips)) || sum(own.map((d) => d.trips)),
        hours: sum(issued.map((l) => (l.meterUnit === "hours" ? l.run : null))), breakdowns: issued.filter((l) => l.breakdown).length,
      };
    }),
    types: [...Map.groupBy(lines, (l) => (l.crusherRole ? "Crusher group" : l.type || "Not a machine"))].map(([label, own]) => ({ label, value: sum(own.map((l) => l.litres)) })).filter((t) => t.value > 0).sort((a, b) => b.value - a.value),
  };
}
export type DailyOverview = Awaited<ReturnType<typeof dailyOverview>>;

/** Work waiting for this person, each only when their role may do something about it. */
export async function waitingWork(db: PrismaClient, actor: AccessScope, siteId?: number, now = today()) {
  if (siteId !== undefined && !coversSites(actor, [siteId])) throw new Refused("That site is not one of yours.");
  const here = <T extends { siteId: number }>(rows: T[]) => rows.filter((r) => siteId === undefined || r.siteId === siteId).length;
  const { warningDays } = await getSettings(db);
  const [checks, requests, machines] = await Promise.all([
    actor.permissions.has("report.verify") && actor.permissions.has("report.view") ? waitingForCheck(db, actor).then(here) : 0,
    actor.permissions.has("report.verify") ? pendingRequests(db, actor).then(here) : 0,
    actor.permissions.has("asset.view") ? listAssets(db, actor, { siteId }) : [],
  ]);
  const papers = machines.map((a) => dueDocuments({ ...a, taxOn: a.taxLifetime ? null : a.taxOn }, now, addDays(now, warningDays)));
  return { checks, requests, expired: papers.filter((p) => p.some((d) => d.expired)).length };
}

/** Diesel figures need both; without them the home page shows payments or saved dashboards. */
export const seesDiesel = (actor: AccessScope) => actor.permissions.has("dashboard.view") && actor.permissions.has("report.view");
