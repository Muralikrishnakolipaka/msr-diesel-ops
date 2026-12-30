/** The register with what each machine is doing now, for the fleet table and the lists behind its counts. */
import type { PrismaClient } from "@/generated/prisma/client";
import type { AccessScope } from "@/features/identity/domain/access";
import { addDays, registrationKey, today } from "@/features/operations/domain/report";
import { listAssets } from "@/features/plant/application/assets";
import { type LastEntry, machineState, withPapers } from "@/features/plant/domain/fleet-summary";
import { getSettings } from "@/features/settings/application/settings";
import { issueLines, lastDays } from "./data";

/** After this long without an entry the register's own status is used. */
export const RECENT_DAYS = 14;

export async function fleetRegister(db: PrismaClient, actor: AccessScope, siteId?: number, now = today()) {
  const seesEntries = actor.permissions.has("dashboard.view") && actor.permissions.has("report.view");
  const [assets, { warningDays }, lines] = await Promise.all([
    listAssets(db, actor, { siteId }), getSettings(db),
    // A machine may have been entered at another site, so the site does not narrow these.
    seesEntries ? issueLines(db, actor, lastDays(RECENT_DAYS, undefined, now)) : [],
  ]);
  const byAsset = new Map<number, LastEntry>();
  const byNumber = new Map<string, LastEntry>();
  // Lines come oldest first, so the last one written wins; two on one day count as broken down if either says so.
  for (const l of lines) {
    if (l.crusherRole) continue;
    const put = <K>(map: Map<K, LastEntry>, key: K) => {
      const earlier = map.get(key);
      map.set(key, { date: l.date, breakdown: l.breakdown || (earlier?.date === l.date && earlier.breakdown) });
    };
    if (l.assetId !== null) put(byAsset, l.assetId);
    else if (l.registration) put(byNumber, registrationKey(l.registration));
  }
  return assets.map((a) => {
    const typed = a.registration ? byNumber.get(registrationKey(a.registration)) : undefined;
    const picked = byAsset.get(a.id);
    const last = picked && typed ? (typed.date > picked.date ? typed : picked) : picked ?? typed;
    return { ...a, state: machineState(a.status, last), lastEntry: last?.date ?? null, papers: withPapers(a, now, addDays(now, warningDays)) };
  });
}
