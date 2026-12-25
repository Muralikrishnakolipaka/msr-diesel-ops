import type { Metadata } from "next";
import Link from "next/link";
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

  return (
    <>
      <h1>Diesel ledger</h1>
      <form className="form card grid2" method="get">
        <label>Site<select name="site" defaultValue={siteId}>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>From<input type="date" name="from" defaultValue={from} /></label>
        <label>To<input type="date" name="to" defaultValue={to} /></label>
        <button className="button">Show</button>
      </form>
      {refused && <p role="alert">{refused}</p>}
      {book && book.rows.length === 0 && <p>No reports between these dates.</p>}
      {book && book.rows.length > 0 && (
        <>
          <div className="scroll">
            <table className="table">
              <thead><tr><th>Date</th><th>Opening</th><th>Received</th><th>Used</th><th>Adjustment</th><th>Balance</th><th>Status</th></tr></thead>
              <tbody>
                {book.rows.map((r) => (
                  <tr key={r.date}>
                    <td><Link href={`/reports/${siteId}/${r.date}`}>{r.date}</Link></td>
                    <td>{r.opening}</td><td>{r.received}</td><td>{r.used}</td><td>{r.adjustment || ""}</td><td>{r.closing}</td><td>{r.status}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>Total</th><td /><td>{sum(book.rows.map((r) => r.received))}</td><td>{sum(book.rows.map((r) => r.used))}</td>
                  <td>{sum(book.rows.map((r) => r.adjustment)) || ""}</td><td /><td />
                </tr>
              </tfoot>
            </table>
          </div>
          {scope.permissions.has("report.export") && (
            <p><a className="button button--quiet" href={`/ledger/excel?site=${siteId}&from=${from}&to=${to}`}>Download Excel</a></p>
          )}
        </>
      )}
    </>
  );
}
