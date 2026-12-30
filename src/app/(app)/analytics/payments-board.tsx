import Link from "next/link";
import { ChartCard } from "@/components/charts/charts";
import { KpiCard } from "@/components/charts/kpi-card";
import { type Datum, RankBars } from "@/components/charts/rank-bars";
import type { AccessScope } from "@/features/identity/domain/access";
import { paymentRows } from "@/features/payments/application/payments";
import { paymentInsights, paymentPeriod } from "@/features/payments/domain/insights";
import { indianToday } from "@/features/payments/domain/payment";
import { db } from "@/infrastructure/db";
import { DailyPayments } from "./daily-payments";
import { type Chosen, keep } from "./filters";
import { rupeesShort } from "./rupees-short";

function Ranking({ title, icon, rows, total }: { title: string; icon: "site" | "rupee" | "clock"; rows: Datum[]; total: number }) {
  return <ChartCard title={title} icon={icon}>{total === 0 ? <p className="hint">Nothing to show yet.</p> : <RankBars data={rows} of={total} prefix="₹" marks={icon !== "clock"} />}</ChartCard>;
}

export async function PaymentsBoard({ scope, chosen }: { scope: AccessScope; chosen: Chosen }) {
  const today = indianToday();
  const { siteId, from, to } = chosen.range;
  const period = paymentPeriod(today, from, to);
  const got = paymentInsights(await paymentRows(db(), scope, siteId, period), today, period);
  const { raised, approved, waiting, decision } = got;
  const total = (rows: { value: number }[]) => rows.reduce((t, r) => t + r.value, 0);
  return (
    <section className="payboard" aria-labelledby="payboard-title">
      <div className="payboard__head"><h2 id="payboard-title">Payments</h2><span className="hint">{period.from === from ? "Without drafts" : `From ${period.from}: payments cover 92 days at most`}</span><Link href="/payments">Open Daily Payments</Link></div>
      <div className="kpis">
        <KpiCard tone="ink" icon="rupee" label="Raised" value={rupeesShort(raised.value)} spark={raised.spark} href={`/analytics/reports${keep(chosen, { show: "suppliers" })}`}
          change={raised.change === null ? null : { amount: raised.change, unit: "%", against: "on last week" }}
          note={`${raised.count} ${raised.count === 1 ? "payment" : "payments"}`} />
        <KpiCard tone="accent" icon="check" label="Approved" value={approved.percent === null ? "—" : `${approved.percent}%`} spark={approved.spark}
          change={approved.points === null ? null : { amount: approved.points, unit: " pts", goodWhenUp: true, against: "on last week" }}
          note={rupeesShort(approved.value)} />
        <KpiCard icon="clock" label="Waiting" value={rupeesShort(waiting.value)} href={`/analytics/reports${keep(chosen, { show: "open" })}`}
          badge={waiting.count ? { text: `${waiting.count} to decide`, tone: "bad" } : { text: "All decided", tone: "good" }}
          note={waiting.oldest === null ? undefined : `oldest ${waiting.oldest} ${waiting.oldest === 1 ? "day" : "days"}`} />
        <KpiCard icon="trend" label="Time to decide" value={decision.hours === null ? "—" : String(decision.hours < 48 ? decision.hours : Math.round(decision.hours / 2.4) / 10)} unit={decision.hours === null ? undefined : decision.hours < 48 ? "hours" : "days"} spark={decision.spark}
          badge={decision.returned ? { text: `${decision.returned} held or sent back`, tone: "plain" } : undefined}
          note={`${decision.count} decided`} />
      </div>
      <DailyPayments days={got.days} />
      <div className="payboard__ranks">
        <Ranking icon="rupee" title="Top suppliers" total={raised.value} rows={got.suppliers.map((r) => ({ label: r.name, value: r.value }))} />
        <Ranking icon="site" title="Spend by site" total={raised.value} rows={got.sites.map((r) => ({ label: r.name, value: r.value }))} />
        <Ranking icon="clock" title="Waiting for" total={total(got.ages)} rows={got.ages.map((a) => ({ label: a.name, value: a.value, note: `${a.count} ${a.count === 1 ? "payment" : "payments"}` }))} />
      </div>
    </section>
  );
}
