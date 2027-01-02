import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { isPaymentUser } from "@/features/identity/domain/permissions";
import { dailyOverview, seesDiesel, waitingWork } from "@/features/analytics/application/overview";
import { directorAccess, paymentRows } from "@/features/payments/application/payments";
import { db } from "@/infrastructure/db";
import { requireUser } from "../../session";
import { Boards } from "./saved-boards";
import { DieselBoard, LivePill } from "./diesel-board";
import { AnalyticsHead } from "./filter-bar";
import { FleetTable } from "./fleet-table";
import { filters } from "./filters";
import { PaymentsBoard } from "./payments-board";
import { refusable } from "./refusal";

export const metadata: Metadata = { title: "Home" };

export default async function Overview({ searchParams }: PageProps<"/analytics">) {
  const { scope } = await requireUser();
  if (isPaymentUser(scope.roleName)) redirect("/payments");
  const may = (p: Parameters<typeof scope.permissions.has>[0]) => scope.permissions.has(p);
  const diesel = seesDiesel(scope);
  if (!diesel && !may("dashboard.view") && !may("payment.view")) return <h1>Not available to your role</h1>;
  const chosen = await filters(scope, await searchParams);
  const { siteId } = chosen.range;
  const { data, problem } = await refusable(async () => {
    const [overview, work, waiting] = await Promise.all([
      diesel ? dailyOverview(db(), scope, chosen.range) : null,
      waitingWork(db(), scope, siteId),
      may("payment.view") ? paymentRows(db(), scope, siteId).then((rows) => rows.filter((r) => r.status === "pending").length) : 0,
    ]);
    return { overview, work, waiting };
  });
  const overview = data?.overview;

  const todo = !data ? [] : [
    { count: overview ? overview.sites.length - overview.reportedToday : 0, one: "site not reported today", many: "sites not reported today", href: "/analytics/reports?show=missing&period=today" },
    { count: data.work.checks, one: "report to check", many: "reports to check", href: "/check" },
    { count: data.work.requests, one: "change request", many: "change requests", href: "/check" },
    { count: data.waiting, one: "payment waiting", many: "payments waiting", href: directorAccess(scope) ? "/payments?tab=director" : "/analytics/reports?show=open" },
    { count: overview?.orderNow ?? 0, one: "site must order diesel", many: "sites must order diesel", href: "/analytics/reports?show=position" },
    { count: overview?.unusual ?? 0, one: "unusual day to look at", many: "unusual days to look at", href: "/analytics/stock" },
    { count: data.work.expired, one: "machine with expired papers", many: "machines with expired papers", href: "/analytics/vehicles?paper=expired" },
  ].filter((t) => t.count > 0);

  const payments = may("payment.view") && !problem && <PaymentsBoard key="payments" scope={scope} chosen={chosen} />;
  const vehicles = may("asset.view") && !problem && <FleetTable scope={scope} siteId={siteId} download={may("report.export")} />;
  // The Director decides payments, so the money comes first.
  const moneyFirst = directorAccess(scope);

  return (
    <>
      <AnalyticsHead scope={scope} here="/analytics" title="Home" chosen={chosen} side={overview && overview.sites.length > 0 ? <LivePill data={overview} /> : null} />
      {problem && <p role="alert">{problem}</p>}
      {data && (todo.length > 0
        ? <ul className="todo" aria-label="Waiting for you">{todo.map((t) => <li key={t.many}><Link href={t.href}><b>{t.count}</b> {t.count === 1 ? t.one : t.many}</Link></li>)}</ul>
        : <p className="hint">Nothing is waiting for you.</p>)}
      {moneyFirst && payments}
      {vehicles}
      {overview && <DieselBoard data={overview} chosen={chosen} />}
      {!diesel && may("dashboard.view") && <Boards scope={scope} chosen={{ ...chosen.range }} />}
      {!moneyFirst && payments}
    </>
  );
}
