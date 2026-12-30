import { MapPinned, ClipboardCheck, FilePenLine, ClockAlert } from "lucide-react";
import type { Metadata } from "next";
import { AutoForm } from "@/components/app/auto-form";
import { DataTable } from "@/components/charts/data-table";
import { readable } from "@/components/charts/figure";
import { dailyOverview, seesDiesel } from "@/features/analytics/application/overview";
import { sitesForDay } from "@/features/operations/application/overview";
import { addDays, isDate, today } from "@/features/operations/domain/report";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "DPR" };

const STATUS = { draft: "Draft", submitted: "To check", verified: "Verified" } as const;

export default async function Dpr({ searchParams }: PageProps<"/dpr">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("report.view")) return <h1>Not available to your role</h1>;
  const requested = (await searchParams).date;
  const now = today();
  const date = typeof requested === "string" && isDate(requested) && requested <= now ? requested : now;
  const sites = await sitesForDay(db(), scope, date);
  const diesel = seesDiesel(scope);
  const overview = diesel ? await dailyOverview(db(), scope, { from: addDays(date, -29), to: date }, date) : null;
  const sent = sites.filter(s => s.status === "submitted" || s.status === "verified").length;
  const drafts = sites.filter(s => s.status === "draft").length;
  const bySite = new Map(overview?.sites.map(s => [s.id, s]));
  const columns = [{ label: "Site" }, { label: "Report status" }, ...(diesel ? [
    { label: "Left (L)", numeric: true }, { label: "Days left", numeric: true }, { label: "Order by" },
    { label: "Used (L)", numeric: true }, { label: "L per hour", numeric: true }, { label: "Reported %", numeric: true },
  ] : [])];
  return <>
    <div className="phead dpr-head">
      <div><h1>DPR</h1><p className="hint">Daily Progress Report · {readable(date)}</p></div>
      <AutoForm action="/dpr" label="Report date" className="dpr-date" values={{ date }}>
        <label>Report date<input type="date" name="date" defaultValue={date} max={now} required /></label>
      </AutoForm>
    </div>
    <section className="dpr-site-summary" aria-label="Daily report status">
      {([
        ["Project sites", sites.length, "sites", MapPinned],
        ["Submitted / verified", sent, "submitted", ClipboardCheck],
        ["Draft", drafts, "draft", FilePenLine],
        ["Not entered", sites.length - sent - drafts, "missing", ClockAlert],
      ] as const).map(([label,value,tone,Icon])=>
        <article className="card dpr-metric" data-tone={tone} key={label}>
          <div className="dpr-metric__head"><span className="dpr-metric__icon"><Icon size={21} strokeWidth={1.9} aria-hidden="true"/></span><span>{label}</span></div>
          <strong>{value.toLocaleString("en-IN")}</strong>
        </article>)}
    </section>
    <h2 className="dpr-list-title">{date === now ? "Sites today" : "Sites on " + readable(date)}</h2>
    {diesel && <p className="hint">Fuel usage and reporting percentage cover the 30 days ending on the selected date.</p>}
    <DataTable noun="site" columns={columns} rows={sites.map(s => {
      const stock = bySite.get(s.id);
      return { id: String(s.id), href: `/reports/${s.id}/${date}`, cells: [s.name, s.status ? STATUS[s.status] : "Not entered", ...(diesel ? [stock?.left ?? null, stock?.cover ?? null, stock?.orderBy ?? null, stock?.used ?? null, stock?.perHour ?? null, stock?.reporting ?? null] : [])] };
    })} />
  </>;
}
