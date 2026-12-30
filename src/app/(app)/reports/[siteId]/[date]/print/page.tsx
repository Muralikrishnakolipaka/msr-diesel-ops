import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/features/settings/application/settings";
import { db } from "@/infrastructure/db";
import { load } from "../load";
import { Sheet } from "../sheet";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Print report" };

export default async function PrintPage({ params }: PageProps<"/reports/[siteId]/[date]/print">) {
  const { view, refused } = await load(params);
  if (!view?.report) return <p role="alert">{refused ?? "There is no report for that day."}</p>;
  return (
    <>
      <h1>Daily working report</h1>
      <p>{(await getSettings(db())).companyName} · {view.site.name} · {view.date} · {view.report.status}</p>
      <Sheet print report={view.report} fields={view.fields} />
      <div className="panel__actions no-print">
        <PrintButton />
        <Link className="button button--quiet" href={`/reports/${view.site.id}/${view.date}`}>Back to the report</Link>
      </div>
    </>
  );
}
