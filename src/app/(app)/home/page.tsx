import type { Metadata } from "next";
import Link from "next/link";
import { sitesForDay } from "@/features/operations/application/overview";
import { today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "Home" };

export default async function Home() {
  const { scope } = await requireUser();
  if (!scope.permissions.has("report.view")) return <h1>Welcome, {scope.userName}</h1>;
  const date = today();
  const sites = await sitesForDay(db(), scope, date);
  return (
    <>
      <h1>Today, {date}</h1>
      {sites.length === 0 ? (
        <p>No sites yet. An administrator adds them and gives you access.</p>
      ) : (
        <ul className="rows">
          {sites.map((site) => (
            <li key={site.id}>
              <Link href={`/reports/${site.id}/${date}`}><strong>{site.name}</strong> · {site.code}</Link>
              <span className={`badge badge--${site.status ?? "none"}`}>{site.status ?? "not entered"}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">Open a site to enter today&apos;s report or go back to an earlier day.</p>
    </>
  );
}
