/** A figure with its recent days drawn beside it and how it has moved. */
interface Props {
  label: string;
  value: string;
  spark: number[];
  /** One line per bar, for its tooltip. */
  tips?: string[];
  tone: "ink" | "good" | "warn" | "plain";
  change?: { amount: number; unit: string; goodWhenUp: boolean } | null;
  badge?: string;
  note: string;
}

export function KpiCard({ label, value, spark, tips, tone, change, badge, note }: Props) {
  const top = Math.max(...spark, 0);
  const up = (change?.amount ?? 0) > 0;
  return (
    <article className={`kpi kpi--${tone}`}>
      <header><h3>{label}</h3>{badge && <span className="kpi__badge">{badge}</span>}</header>
      <div className="kpi__figure">
        <p className="kpi__value">{value}</p>
        {/* Decoration for the figure beside it; the daily chart below carries the numbers. */}
        <span className="kpi__spark" aria-hidden="true">
          {spark.map((v, i) => <i key={i} data-tip={tips?.[i]} style={{ height: `${top ? Math.max(8, (v / top) * 100) : 8}%` }} />)}
        </span>
      </div>
      {change && change.amount !== 0 && (
        <p className={`kpi__change ${up === change.goodWhenUp ? "is-good" : "is-bad"}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={up ? "M3 17l6-6 4 4 8-8M15 7h6v6" : "M3 7l6 6 4-4 8 8M15 17h6v-6"} /></svg>
          <strong>{up ? "+" : ""}{change.amount}{change.unit}</strong> <span>on the 7 days before</span>
        </p>
      )}
      <p className="kpi__note">{note}</p>
    </article>
  );
}
