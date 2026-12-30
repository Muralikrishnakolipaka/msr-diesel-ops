/** The register with what each machine is doing now, for the fleet table and the lists behind its counts. */
import type { PrismaClient } from "@/generated/prisma/client";
import type { AccessScope } from "@/features/identity/domain/access";
import { addDays, hasSerial, registrationKey, today } from "@/features/operations/domain/report";
import { isNoWork } from "@/features/operations/domain/dpr";
import { listAssets } from "@/features/plant/application/assets";
import { type LastEntry, machineState, mergeLastEntry, withPapers } from "@/features/plant/domain/fleet-summary";
import { getSettings } from "@/features/settings/application/settings";
import { issueLines, lastDays } from "./data";

/** After this long without an entry the register's own status is used. */
export const RECENT_DAYS = 14;

export async function fleetRegister(db: PrismaClient, actor: AccessScope, siteId?: number, now = today()) {
  const seesEntries = actor.permissions.has("dashboard.view") && actor.permissions.has("report.view");
  const [assets, { warningDays }, lines] = await Promise.all([
    listAssets(db, actor, { siteId }), getSettings(db),
    // A machine may have been entered at another site, so the site does not narrow these.
    seesEntries ? issueLines(db, actor, lastDays(RECENT_DAYS, undefined, now), true) : [],
  ]);
  const byAsset = new Map<number, LastEntry>();
  const byNumber = new Map<string, LastEntry>();
  // Only submitted/verified lines affect the official fleet summary, never incomplete drafts.
  for (const l of lines) {
    if (l.crusherRole && (l.crusherRole !== "fuel" || l.assetId === null)) continue;
    const put = <K>(map: Map<K, LastEntry>, key: K) => {
      const earlier = map.get(key);
      map.set(key, mergeLastEntry(earlier, { date: l.date, breakdown: l.breakdown, idle: isNoWork(l.remarks) })!);
    };
    if (l.assetId !== null) put(byAsset, l.assetId);
    else if (hasSerial(l.registration)) put(byNumber, `${l.siteId}:${registrationKey(l.registration)}`);
  }
  return assets.map((a) => {
    const typed = hasSerial(a.registration) ? byNumber.get(`${a.siteId}:${registrationKey(a.registration)}`) : undefined;
    const picked = byAsset.get(a.id);
    const last = mergeLastEntry(picked, typed);
    return { ...a, state: machineState(a.status, last), lastEntry: last?.date ?? null, papers: withPapers(a, now, addDays(now, warningDays)) };
  });
}
