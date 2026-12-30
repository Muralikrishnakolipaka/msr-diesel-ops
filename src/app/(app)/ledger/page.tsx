import { ReportDownloads } from "@/components/app/report-downloads";
import type { Metadata } from "next";
import { AutoForm } from "@/components/app/auto-form";
import { AreaLine, ChartCard, Columns } from "@/components/charts/charts";
import { DataTable } from "@/components/charts/data-table";
import { Tile } from "@/components/charts/tile";
import { Refused } from "@/features/identity/domain/access";
import { ledger } from "@/features/operations/application/overview";
import { addDays, sum, today } from "@/features/operations/domain/report";
import { listSites } from "@/features/sites/application/sites";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";

export const metadata: Metadata = { title: "Ledger" };

export default async function Ledger({ searchParams }: PageProps<"/ledger">) {
  const { scope } = await requireUser();
  if (!scope.permissions.has("report.view")) return <h1>Not available to your role</h1>;
  const query = await searchParams;
  const one = (name: string) => (typeof query[name] === "string" && query[name] ? (query[name] as string) : undefined);
  const sites = await listSites(db(), scope);
  const siteId = Number(one("site") ?? sites[0]?.id);
  const from = one("from") ?? addDays(today(), -30);
  const to = one("to") ?? today();
  if (!sites.length) return <><h1>Ledger</h1><p>No sites yet.</p></>;

  let book: Awaited<ReturnType<typeof ledger>> | null = null;
  let refused = "";
  try {
    book = await ledger(db(), scope, siteId, from, to);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    refused = error.message;
  }

  const byDate = [...(book?.rows ?? [])].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <>
      <h1>Diesel ledger</h1>
      <AutoForm action="/ledger" className="form card filters" label="Site and dates" values={{ site: String(siteId), from, to }}>
        <label>Site<select name="site" defaultValue={siteId}>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
      </AutoForm>
      {refused && <p role="alert">{refused}</p>}
      {book && book.rows.length === 0 && <p>No reports between these dates.</p>}
      {book && book.rows.length > 0 && (
        <>
          <div className="tiles">
            <Tile label="Received (L)" value={sum(book.rows.map((r) => r.received))} icon="fuel" />
            <Tile label="Used (L)" value={sum(book.rows.map((r) => r.used))} icon="trend" />
            <Tile label="Adjustments (L)" value={sum(book.rows.map((r) => r.adjustment))} icon="alert" />
            <Tile label="Left in tank (L)" value={Number(book.rows.reduce((last, r) => (r.date > last.date ? r : last)).closing)} icon="fuel" />
          </div>
          <div className="board">
            <ChartCard title="Left in tank" wide><AreaLine label="Left in tank" data={byDate.map((r) => ({ label: r.date, value: Number(r.closing) }))} /></ChartCard>
            <ChartCard title="Used each day" wide><Columns data={byDate.slice(-31).map((r) => ({ label: r.date, value: Number(r.used) }))} /></ChartCard>
          </div>
          <DataTable
            noun="report"
            sort={{ column: 0, down: true }}
            columns={[{ label: "Date" }, ...["Opening", "Received", "Used", "Adjustment", "Balance"].map((label) => ({ label, numeric: true })), { label: "Status" }]}
            rows={book.rows.map((r) => ({ id: r.date, href: `/reports/${siteId}/${r.date}`, cells: [r.date, Number(r.opening), Number(r.received), Number(r.used), Number(r.adjustment), Number(r.closing), r.status] }))}
          />
          {scope.permissions.has("report.export") && (
            <ReportDownloads href={`/ledger/excel?site=${siteId}&from=${from}&to=${to}`}/>
          )}
        </>
      )}
    </>
  );
}
