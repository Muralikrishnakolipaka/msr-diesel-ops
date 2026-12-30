"use client";

import { useState } from "react";
import type { PaymentInsights } from "@/features/payments/domain/insights";
import { rupeesShort } from "./rupees-short";

const PARTS = [["approved", "Approved"], ["waiting", "Waiting for approval"], ["returned", "Held or sent back"]] as const;
const exact = (value: number) => `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value)}`;
const short = (date: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
const total = (d: PaymentInsights["days"][number]) => d.approved + d.waiting + d.returned;

export function DailyPayments({ days }: { days: PaymentInsights["days"] }) {
  const [chosen, setChosen] = useState(() => days.reduce((best, d, i) => (total(d) > 0 ? i : best), days.length - 1));
  const [hidden, setHidden] = useState<string[]>([]);
  const shown = PARTS.filter(([key]) => !hidden.includes(key));
  // Fewer days can arrive when the dates above change.
  const at = Math.min(chosen, days.length - 1);
  const day = days[at];
  const top = Math.max(...days.map((d) => shown.reduce((t, [key]) => t + d[key], 0)), 1);
  const ends = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (days.length - 1))))];
  return (
    <section className="card paydays" aria-labelledby="paydays-title">
      <h3 id="paydays-title">Payments per day</h3>
      <p className="hint">By where each payment stands. Press a name below to hide or show it.</p>
      <ul className="paydays__legend">
        {PARTS.map(([key, label]) => (
          <li key={key}>
            <button type="button" aria-pressed={!hidden.includes(key)} onClick={() => setHidden(hidden.includes(key) ? hidden.filter((h) => h !== key) : [...hidden, key])}>
              <i className={`paydays__${key}`} />{label}<strong>{rupeesShort(days.reduce((t, d) => t + d[key], 0))}</strong>
            </button>
          </li>
        ))}
      </ul>
      <p className="paydays__pill" role="status">
        <strong>{short(day.date)}</strong>
        <span>{day.count} {day.count === 1 ? "payment" : "payments"}</span>
        <span>{exact(total(day))}</span>
        <span>{exact(day.approved)} approved</span>
      </p>
      <div className="paydays__plot">
        <div className="paydays__scale" aria-hidden="true"><span>{rupeesShort(top)}</span><span>{rupeesShort(top / 2)}</span><span>0</span></div>
        <div className="paydays__bars">
          {days.map((d, i) => (
            <button key={d.date} type="button" aria-pressed={i === at} aria-label={`${short(d.date)}: ${exact(total(d))}, ${d.count} payments`}
              onClick={() => setChosen(i)} onMouseEnter={() => setChosen(i)} onFocus={() => setChosen(i)}>
              {shown.map(([key]) => d[key] > 0 && <i key={key} className={`paydays__${key}`} style={{ height: `${(d[key] / top) * 100}%` }} />)}
            </button>
          ))}
        </div>
      </div>
      <div className="paydays__ends" aria-hidden="true">{ends.map((i) => <span key={i}>{short(days[i].date)}</span>)}</div>
    </section>
  );
}
