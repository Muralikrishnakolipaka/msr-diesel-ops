// Turns a stored entry into words. Shared by the screen and the download, so both say the same.

export const words = (action: string) => action.replace(/[._]/g, " ").replace(/^./, (c) => c.toUpperCase());

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const fields = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const label = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).replace(/ Id$/, "");

type SiteName = (id: number) => string;

function show(key: string, value: unknown, siteName: SiteName): string {
  if (value === undefined || value === null || value === "") return "—";
  if (key === "siteId" && typeof value === "number") return siteName(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "sites" && Array.isArray(value)) return value.map((v) => (typeof v === "number" ? siteName(v) : String(v))).join(", ") || "none";
  if (Array.isArray(value)) return value.length ? value.map((v) => show("", v, siteName)).join(", ") : "none";
  const inner = fields(value);
  return inner ? Object.entries(inner).map(([k, v]) => `${label(k)} ${show(k, v, siteName)}`).join(", ") : String(value);
}

/** One line per field. With both sides known, only what differs. */
export function changes(before: unknown, after: unknown, siteName: SiteName): string[] {
  const [old, now] = [fields(before), fields(after)];
  if (!old && !now) return [];
  return [...new Set([...Object.keys(old ?? {}), ...Object.keys(now ?? {})])].flatMap((key) => {
    const [from, to] = [show(key, old?.[key], siteName), show(key, now?.[key], siteName)];
    if (old && now) return from === to ? [] : [`${label(key)}: ${from} → ${to}`];
    return [`${label(key)}: ${old ? from : to}`];
  });
}

/** A name from the entry itself, as it was then. Also covers entries written before names were kept. */
export function nameIn(...sides: unknown[]): string | null {
  for (const side of sides) {
    const own = fields(side);
    for (const key of ["supplier", "name", "registration", "label", "description", "date", "Day"]) {
      const value = own?.[key];
      if (typeof value === "string" && value.trim()) return value.trim().slice(0, 200);
    }
  }
  return null;
}

export interface Subject {
  action: string;
  subjectType: string;
  subjectId: string;
  subjectName: string | null;
  siteId: number | null;
}

/** "Payment PAY-1A2B3C4D · Supplier", rather than a long id. */
export function subjectText({ subjectType, subjectId, subjectName }: Subject): string {
  const type = (subjectType === "activity" ? "activity log" : subjectType).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  const uuid = /^[0-9a-f]{8}-/.test(subjectId);
  const code = subjectType === "payment" && uuid ? `PAY-${subjectId.slice(0, 8).toUpperCase()}` : uuid || subjectName || subjectType === "activity" ? "" : subjectId;
  return [[type, code].filter(Boolean).join(" "), subjectName].filter(Boolean).join(" · ");
}

export function subjectLink({ action, subjectType, subjectId, subjectName, siteId }: Subject): string | null {
  if (subjectType === "payment" && /^[0-9a-f-]{36}$/.test(subjectId) && action !== "payment.removed" && action !== "payment.draft_discarded") return `/payments/${subjectId}`;
  if (subjectType === "asset" && /^\d+$/.test(subjectId)) return `/assets/${subjectId}`;
  if (subjectType === "daily_report" && siteId && subjectName && isDate(subjectName)) return `/reports/${siteId}/${subjectName}`;
  return null;
}
