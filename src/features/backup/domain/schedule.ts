/** When a backup is due, which ones to keep, and when to warn. Times of day are India time. */
const IST_MS = 5.5 * 3_600_000;
const STALE_MS = 26 * 3_600_000;
/** Every copy this close to the newest stays, so one taken before a risky change survives the next run. */
const RECENT_MS = 48 * 3_600_000;

const istDay = (at: Date) => new Date(at.getTime() + IST_MS).toISOString().slice(0, 10);
const istTime = (at: Date) => new Date(at.getTime() + IST_MS).toISOString().slice(11, 16);

/** Due once a day, at or after the set time. `lastScheduled` is when the latest scheduled run was queued. */
export const isDue = (now: Date, time: string, lastScheduled: Date | null) =>
  istTime(now) >= time && (lastScheduled === null || istDay(lastScheduled) !== istDay(now));

/** Everything recent, plus the newest of each of the last `daily` days that have one and of the last `monthly` months. */
export function toKeep<T extends { at: Date }>(backups: readonly T[], daily: number, monthly: number): Set<T> {
  const newestFirst = [...backups].sort((a, b) => b.at.getTime() - a.at.getTime());
  const keep = new Set<T>(newestFirst.filter((b) => newestFirst[0].at.getTime() - b.at.getTime() < RECENT_MS));
  for (const [length, count] of [[10, daily], [7, monthly]]) {
    const periods = new Set<string>();
    for (const backup of newestFirst) {
      const period = istDay(backup.at).slice(0, length);
      if (periods.has(period) || periods.size >= count) continue;
      periods.add(period);
      keep.add(backup);
    }
  }
  return keep;
}

export interface Health {
  destinations: number;
  lastGood: Date | null;
  lastFailed: boolean;
}

export function warning({ destinations, lastGood, lastFailed }: Health, now = new Date()): string | null {
  if (!destinations) return "Backups are not set up.";
  if (lastFailed) return "The last backup failed.";
  if (!lastGood) return "No backup has been made yet.";
  return now.getTime() - lastGood.getTime() > STALE_MS ? "The last good backup is more than 26 hours old." : null;
}
