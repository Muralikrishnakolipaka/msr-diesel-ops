import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { sitesForDay } from "@/features/operations/application/overview";
import { isSupervisor } from "@/features/operations/application/reports";
import { today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { Boards } from "../analytics/boards";

export const metadata: Metadata = { title: "Home" };

export default async function Home() {
  const { scope } = await requireUser();
  // Supervisors come here to enter the day. Everyone else who may see figures gets the dashboard.
  const entry = isSupervisor(scope) && scope.permissions.has("report.create");
  const analytics = !entry && scope.permissions.has("dashboard.view") && scope.permissions.has("report.view");
  if (!scope.permissions.has("report.view") && scope.permissions.has("payment.view")) redirect("/payments");
  if (!scope.permissions.has("report.view")) return <><p className="eyebrow">M.S.R. DIESEL OPERATIONS</p><h1>Welcome, {scope.userName}</h1><p className="hint">Your role does not include daily report access. Ask an administrator if you need another permission.</p></>;
  const date = today();
  const sites = await sitesForDay(db(), scope, date);
  const submitted = sites.filter((site) => site.status === "submitted").length;
  const verified = sites.filter((site) => site.status === "verified").length;
  const missing = sites.filter((site) => site.status === null || site.status === "draft").length;
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">OPERATIONS OVERVIEW · {date}</p>
          <h1>{analytics ? `Welcome, ${scope.userName}` : "Today at a glance"}</h1>
          <p className="hint">{analytics
            ? <>{submitted + verified} of {sites.length} sites have reported today. {submitted > 0 && scope.permissions.has("report.verify") && <Link href="/check">{submitted} waiting for your check.</Link>}</>
            : <>Open a site to enter today&apos;s diesel report or check its progress.</>}</p>
        </div>
        {scope.permissions.has("asset.manage") && <Link href="/assets/new" className="button button--quiet button--small">Add a machine <span aria-hidden="true">↗</span></Link>}
      </div>
      {analytics && <Boards scope={scope} chosen={{}} />}
      <section className="home-summary" aria-label="Today’s reporting status">
        <div className="home-summary__key"><span>Sites in view</span><strong>{sites.length}</strong><small>Active project sites</small></div>
        <div><span>Submitted</span><strong>{submitted}</strong><small>Ready for office check</small></div>
        <div><span>Verified</span><strong>{verified}</strong><small>Checked by the office</small></div>
        <div><span>Not submitted</span><strong>{missing}</strong><small>Still needs a report</small></div>
      </section>
      <div className="section-heading"><div><h2>Project sites</h2><p>Daily reports for {date}</p></div><span className="section-heading__count">{sites.length} {sites.length === 1 ? "site" : "sites"}</span></div>
      {sites.length === 0 ? (
        <div className="empty-state"><span className="empty-state__icon" aria-hidden="true">⌂</span><h3>No active sites yet</h3><p>An administrator can add a project site and give you access.</p></div>
      ) : (
        <ul className="site-list">
          {sites.map((site) => (
            <li key={site.id} className="site-card">
              <Link href={`/reports/${site.id}/${date}`} className="site-card__main">
                <span className="site-card__glyph" aria-hidden="true">{site.code.slice(0, 2).toLocaleUpperCase()}</span>
                <span className="site-card__name"><strong>{site.name}</strong><small>{site.code} <span aria-hidden="true">·</span> Daily report</small></span>
                <span className={`badge badge--${site.status ?? "none"}`}>{site.status ?? "not entered"}</span>
                <span className="site-card__arrow" aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
