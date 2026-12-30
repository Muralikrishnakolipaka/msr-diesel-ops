import Link from "next/link";
import { KpiCard } from "@/components/charts/kpi-card";
import type { AccessScope } from "@/features/identity/domain/access";
import { paymentRows } from "@/features/payments/application/payments";
import { paymentInsights } from "@/features/payments/domain/insights";
import { indianToday } from "@/features/payments/domain/payment";
import { db } from "@/infrastructure/db";
import { DailyPayments } from "./daily-payments";
import { rupeesShort } from "./rupees-short";

function Ranking({ title, rows }: { title: string; rows: { name: string; value: number; share: number; note: string }[] }) {
  const top = Math.max(...rows.map((r) => r.value), 1);
  return (
    <section className="card chartcard">
      <h3>{title}</h3>
      {rows.every((r) => r.value === 0) ? <p className="hint">Nothing to show yet.</p> : (
        <ol className="rank">
          {rows.map((r, i) => (
            <li key={r.name}>
              <span className="rank__n">{i + 1}</span><span className="rank__name">{r.name}</span>
              <span className="rank__value">{rupeesShort(r.value)} <small>{r.note}</small></span>
              <span className="rank__track"><i style={{ width: `${(r.value / top) * 100}%` }} /></span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export async function PaymentsBoard({ scope, siteId }: { scope: AccessScope; siteId?: number }) {
  const got = paymentInsights(await paymentRows(db(), scope, siteId), indianToday());
  const { raised, approved, waiting, decision } = got;
  const waitingTotal = got.ages.reduce((t, a) => t + a.value, 0);
  return (
    <section className="payboard" aria-labelledby="payboard-title">
      <div className="payboard__head"><h2 id="payboard-title">Payments</h2><Link href="/payments">Open Daily Payments</Link></div>
      <p className="hint">Last 30 days, without drafts. The site choice applies here; the dates do not.</p>
      <div className="kpis">
        <KpiCard tone="ink" label="Raised" value={rupeesShort(raised.value)} spark={raised.spark}
          change={raised.change === null ? null : { amount: raised.change, unit: "%", goodWhenUp: true }}
          note={`${raised.count} ${raised.count === 1 ? "payment" : "payments"} in the last 30 days`} />
        <KpiCard tone="good" label="Approved" value={approved.percent === null ? "—" : `${approved.percent}%`} spark={approved.spark}
          change={approved.points === null ? null : { amount: approved.points, unit: " pts", goodWhenUp: true }}
          note={`${rupeesShort(approved.value)} of the value raised in 30 days`} />
        <KpiCard tone={waiting.count ? "warn" : "good"} label="Waiting for approval" value={rupeesShort(waiting.value)} spark={waiting.spark}
          badge={waiting.count ? `${waiting.count} to decide` : "All decided"}
          note={waiting.oldest === null ? "Nothing is waiting" : `Oldest is ${waiting.oldest} ${waiting.oldest === 1 ? "day" : "days"} old`} />
        <KpiCard tone="plain" label="Time to decide" value={decision.hours === null ? "—" : decision.hours < 48 ? `${decision.hours} h` : `${Math.round(decision.hours / 2.4) / 10} days`} spark={decision.spark}
          badge={decision.returned ? `${decision.returned} held or sent back` : undefined}
          note={`Average over ${decision.count} decided in 30 days`} />
      </div>
      <DailyPayments days={got.days} />
      <div className="payboard__ranks">
        <Ranking title="Top suppliers" rows={got.suppliers.map((r) => ({ ...r, note: `${r.share}%` }))} />
        <Ranking title="Spend by site" rows={got.sites.map((r) => ({ ...r, note: `${r.share}%` }))} />
        <Ranking title="How long the waiting ones have waited" rows={got.ages.map((a) => ({ name: a.name, value: a.value, share: waitingTotal ? Math.round((a.value / waitingTotal) * 100) : 0, note: String(a.count) }))} />
      </div>
    </section>
  );
}
