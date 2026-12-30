import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { readable } from "@/components/charts/figure";
import { sitesForDay } from "@/features/operations/application/overview";
import { today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { homeOf } from "./home-of";

export const metadata: Metadata = { title: "Home" };

export default async function Home() {
  const { scope } = await requireUser();
  if (homeOf(scope) !== "/home") redirect(homeOf(scope));
  if (!scope.permissions.has("report.view")) return <><h1>Welcome, {scope.userName}</h1><p className="hint">Your role does not include daily report access. Ask an administrator if you need another permission.</p></>;
  const date = today();
  const sites = await sitesForDay(db(), scope, date);
  const sent = sites.filter((site) => site.status === "submitted" || site.status === "verified").length;
  return (
    <>
      <div className="phead">
        <h1>Today, {readable(date)}</h1>
        <p className="live"><i className={sent === sites.length ? "tone-good" : "tone-bad"} aria-hidden="true" /><span><b>{sent} of {sites.length}</b> sent</span></p>
      </div>
      {sites.length === 0 ? (
        <div className="empty-state"><span className="empty-state__icon" aria-hidden="true">⌂</span><h3>No active sites yet</h3><p>An administrator can add a project site and give you access.</p></div>
      ) : (
        <ul className="site-list">
          {sites.map((site) => (
            <li key={site.id} className="site-card">
              <Link href={`/reports/${site.id}/${date}`} className="site-card__main">
                <span className="site-card__glyph" aria-hidden="true">{site.code.slice(0, 2).toLocaleUpperCase()}</span>
                <span className="site-card__name"><strong>{site.name}</strong></span>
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
