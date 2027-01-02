"use client";

import Link from "next/link";
import { Bell, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export type PendingDpr = {
  id: number;
  siteId: number;
  site: string;
  date: string;
  submittedBy: string | null;
  submittedAt: string | null;
};

export const noticeKey = (report: PendingDpr) => `${report.id}:${report.submittedAt ?? ""}`;

/** Compare submission identities so a resubmission is a new notice, even if the count is unchanged. */
export function newDprs(previous: PendingDpr[] | null, current: PendingDpr[]) {
  if (previous === null) return [];
  const seen = new Set(previous.map(noticeKey));
  return current.filter(report => !seen.has(noticeKey(report)));
}

export function useDprReviewNotices(enabled: boolean) {
  const [pending, setPending] = useState<PendingDpr[]>([]);
  const [notices, setNotices] = useState<PendingDpr[]>([]);
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let inFlight = false;
    let previous: PendingDpr[] | null = null;
    const controller = new AbortController();
    async function refresh() {
      if (stopped || inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      try {
        const response = await fetch("/check/notifications", { cache: "no-store", signal: controller.signal });
        if (stopped) return;
        if (response.status === 401 || response.status === 403) {
          previous = null;
          setPending([]);
          setNotices([]);
          return;
        }
        if (!response.ok) return;
        const { pending: next } = await response.json() as { pending: PendingDpr[] };
        if (stopped || !Array.isArray(next)) return;
        const fresh = newDprs(previous, next);
        const stillPending = new Set(next.map(noticeKey));
        const changed = previous !== null && (fresh.length > 0 || previous.some(report => !stillPending.has(noticeKey(report))));
        previous = next;
        setPending(next);
        setNotices(old => [...old.filter(report => stillPending.has(noticeKey(report))), ...fresh]);
        if (changed && window.location.pathname === "/check") router.refresh();
      } catch {
        // Preserve the last known count during transient network errors; retry on the next interval.
      } finally {
        inFlight = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 10_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [enabled, router]);
  const dismiss = (key: string) => setNotices(old => old.filter(report => noticeKey(report) !== key));
  return { count: enabled ? pending.length : 0, notices: enabled ? notices : [], dismiss };
}

export function ReviewBadge({ count }: { count: number }) {
  return count > 0 ? <span className="dpr-review-badge" aria-label={`${count} pending DPRs`}>{count}</span> : null;
}

export function DprReviewToast({ notices, dismiss }: { notices: PendingDpr[]; dismiss: (key: string) => void }) {
  const report = notices[0];
  return (
    <div className="dpr-review-notices" aria-live="polite" aria-atomic="true">
      {report && (
        <section className="dpr-review-toast" key={noticeKey(report)} aria-label="New DPR submitted">
          <div className="dpr-review-toast__heading">
            <Bell size={19} aria-hidden="true" />
            <strong>New DPR Submitted</strong>
            <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(noticeKey(report))}><X size={19} aria-hidden="true" /></button>
          </div>
          <dl>
            <dt>Site</dt><dd>{report.site}</dd>
            <dt>Report Date</dt><dd>{report.date.split("-").reverse().join("-")}</dd>
            <dt>Submitted By</dt><dd>{report.submittedBy || "—"}</dd>
          </dl>
          <div className="dpr-review-toast__foot">
            <Link href={`/reports/${report.siteId}/${report.date}`} onClick={() => dismiss(noticeKey(report))}>View Report</Link>
            {notices.length > 1 && <small>+{notices.length - 1} new</small>}
          </div>
        </section>
      )}
    </div>
  );
}
