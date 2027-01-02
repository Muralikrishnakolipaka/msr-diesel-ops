import type { Metadata } from "next";
import { AutoForm } from "@/components/app/auto-form";
import { readable } from "@/components/charts/figure";
import Link from "next/link";
import { sitesForDay, waitingForCheck } from "@/features/operations/application/overview";
import { pendingRequests } from "@/features/operations/application/requests";
import { isDate, today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "DPR Review" };

export default async function Check({ searchParams }: PageProps<"/check">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("report.verify") || !scope.permissions.has("report.view")) return <h1>Not available to your role</h1>;
  const { date: asked } = await searchParams;
  const date = typeof asked === "string" && isDate(asked) ? asked : today();
  const [sites, waiting, requests] = await Promise.all([sitesForDay(db(), scope, date), waitingForCheck(db(), scope), pendingRequests(db(), scope)]);
  const missing = sites.filter((s) => s.status === null || s.status === "draft");

  return (
    <>
      <h1>DPR Review</h1>
      {requests.length > 0 && (
        <>
          <h2>Change requests</h2>
          <ul className="rows">
            {requests.map((r) => (
              <li key={r.id}>
                <Link href={`/reports/${r.siteId}/${r.date}`}><strong>{r.site}</strong> · {readable(r.date)}</Link>
                <span>{r.by}: {r.reason}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>Pending review</h2>
      {waiting.length === 0 ? <p>Nothing is waiting.</p> : (
        <ul className="rows">
          {waiting.map((r) => (
            <li key={`${r.siteId}-${r.date}`}>
              <Link href={`/reports/${r.siteId}/${r.date}`}><strong>{r.site}</strong> · {readable(r.date)}</Link>
              <span>{r.used} L used · {r.submittedBy}</span>
            </li>
          ))}
        </ul>
      )}
      <h2>Not submitted</h2>
      <AutoForm action="/check" className="form card filters" label="Day" values={{ date }}>
        <label>Day<input type="date" name="date" defaultValue={date} max={today()} /></label>
      </AutoForm>
      {missing.length === 0 ? <p>Every site has submitted for {readable(date)}.</p> : (
        <ul className="rows">
          {missing.map((s) => (
            <li key={s.id}>
              <Link href={`/reports/${s.id}/${date}`}><strong>{s.name}</strong></Link>
              <span>{s.status === "draft" ? "entered, not submitted" : "nothing entered"}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
