/** Which site-days should have a report. A site counts from the day its stock starts. */
import { addDays } from "@/features/operations/domain/report";

export interface SiteStart {
  id: number;
  name: string;
  /** First day a report is expected. */
  since: string;
}

export const datesIn = (from: string, to: string) => {
  const dates: string[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date);
  return dates;
};

/** Every site-day in the range that should have a report, up to today. */
export const expectedDays = (sites: readonly SiteStart[], from: string, to: string, today: string) =>
  datesIn(from, to < today ? to : today).flatMap((date) => sites.filter((s) => s.since <= date).map((s) => ({ siteId: s.id, site: s.name, date })));

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
