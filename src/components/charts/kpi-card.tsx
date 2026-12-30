/** A figure with its recent days drawn beside it and how it has moved. The first card on a row is ink, the second the accent. */
import Link from "next/link";
import { ChartIcon, type IconName } from "./icons";

interface Props {
  label: string;
  value: string;
  unit?: string;
  icon: IconName;
  tone?: "ink" | "accent" | "plain";
  /** Recent days, oldest first. Drawn only when at least three of them have something in them. */
  spark?: number[];
  change?: { amount: number; unit: string; goodWhenUp?: boolean; against: string } | null;
  badge?: { text: string; tone: "good" | "bad" | "plain" };
  note?: string;
  href?: string;
}

function Spark({ values }: { values: number[] }) {
  const top = Math.max(...values);
  const at = values.map((v, i) => `${((i / (values.length - 1)) * 96 + 2).toFixed(1)} ${(27 - (v / top) * 24).toFixed(1)}`);
  return <svg className="kpi__spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path d={`M${at.join("L")}`} /></svg>;
}

export function KpiCard({ label, value, unit, icon, tone = "plain", spark = [], change, badge, note, href }: Props) {
  const up = (change?.amount ?? 0) > 0;
  const feeling = change?.goodWhenUp === undefined ? "" : up === change.goodWhenUp ? "is-good" : "is-bad";
  return (
    <article className={`kpi kpi--${tone}`}>
      <h3><ChartIcon name={icon} />{href ? <Link href={href}>{label}</Link> : label}</h3>
      <div className="kpi__figure">
        <p className="kpi__value">{value}{unit && <small>{unit}</small>}</p>
        {spark.filter((v) => v > 0).length > 2 && <Spark values={spark} />}
      </div>
      <p className="kpi__foot">
        {badge && <span className={`kpi__badge kpi__badge--${badge.tone}`}>{badge.text}</span>}
        {change && <span className={`kpi__change ${feeling}`}><b>{change.amount === 0 ? "No change" : `${up ? "▲" : "▼"} ${Math.abs(change.amount)}${change.unit}`}</b> {change.against}</span>}
        {note && <span>{note}</span>}
      </p>
    </article>
  );
}
