import Link from "next/link";
import { KpiCard } from "@/components/charts/kpi-card";
import { type Datum, RankBars } from "@/components/charts/rank-bars";
import type { AccessScope } from "@/features/identity/domain/access";
import { paymentRows } from "@/features/payments/application/payments";
import { paymentInsights, paymentPeriod } from "@/features/payments/domain/insights";
import { indianToday } from "@/features/payments/domain/payment";
import { db } from "@/infrastructure/db";
import { DailyPayments } from "./daily-payments";
import { rupeesShort } from "./rupees-short";

function Ranking({ title, rows, total }: { title: string; rows: Datum[]; total: number }) {
  return (
    <section className="card chartcard">
      <h3>{title}</h3>
      {total === 0 ? <p className="hint">Nothing to show yet.</p> : <RankBars data={rows} of={total} prefix="₹" />}
    </section>
  );
}

export async function PaymentsBoard({ scope, siteId, from, to }: { scope: AccessScope; siteId?: number; from?: string; to?: string }) {
  const today = indianToday();
  const period = paymentPeriod(today, from, to);
  const got = paymentInsights(await paymentRows(db(), scope, siteId, period), today, period);
  const span = `${period.days} days`;
  const tips = (values: number[], words: string) => values.map((v, i) => `${got.days[got.days.length - values.length + i].date}\n${words === "decided" ? `${v} decided` : `${rupeesShort(v)} ${words}`}`);
  const { raised, approved, waiting, decision } = got;
  const total = (rows: { value: number }[]) => rows.reduce((t, r) => t + r.value, 0);
  return (
    <section className="payboard" aria-labelledby="payboard-title">
      <div className="payboard__head"><h2 id="payboard-title">Payments</h2><Link href="/payments">Open Daily Payments</Link></div>
      <p className="hint">{period.from} to {period.to}, without drafts. The site and dates chosen above apply; without dates, the last 30 days.</p>
      <div className="kpis">
        <KpiCard tone="ink" label="Raised" value={rupeesShort(raised.value)} spark={raised.spark} tips={tips(raised.spark, "raised")}
          change={raised.change === null ? null : { amount: raised.change, unit: "%", goodWhenUp: true }}
          note={`${raised.count} ${raised.count === 1 ? "payment" : "payments"} in ${span}`} />
        <KpiCard tone="good" label="Approved" value={approved.percent === null ? "—" : `${approved.percent}%`} spark={approved.spark} tips={tips(approved.spark, "approved")}
          change={approved.points === null ? null : { amount: approved.points, unit: " pts", goodWhenUp: true }}
          note={`${rupeesShort(approved.value)} of the value raised in ${span}`} />
        <KpiCard tone={waiting.count ? "warn" : "good"} label="Waiting for approval" value={rupeesShort(waiting.value)} spark={waiting.spark} tips={tips(waiting.spark, "waiting")}
          badge={waiting.count ? `${waiting.count} to decide` : "All decided"}
          note={waiting.oldest === null ? "Nothing is waiting" : `Oldest is ${waiting.oldest} ${waiting.oldest === 1 ? "day" : "days"} old`} />
        <KpiCard tone="plain" label="Time to decide" value={decision.hours === null ? "—" : decision.hours < 48 ? `${decision.hours} h` : `${Math.round(decision.hours / 2.4) / 10} days`} spark={decision.spark} tips={tips(decision.spark, "decided")}
          badge={decision.returned ? `${decision.returned} held or sent back` : undefined}
          note={`Average over ${decision.count} decided in ${span}`} />
      </div>
      <DailyPayments days={got.days} />
      <div className="payboard__ranks">
        <Ranking title="Top suppliers" total={raised.value} rows={got.suppliers.map((r) => ({ label: r.name, value: r.value }))} />
        <Ranking title="Spend by site" total={raised.value} rows={got.sites.map((r) => ({ label: r.name, value: r.value }))} />
        <Ranking title="How long the waiting ones have waited" total={total(got.ages)} rows={got.ages.map((a) => ({ label: a.name, value: a.value, note: `${a.count} ${a.count === 1 ? "payment" : "payments"}` }))} />
      </div>
    </section>
  );
}
