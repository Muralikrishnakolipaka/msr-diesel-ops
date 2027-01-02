import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { ChartIcon, type IconName } from "@/components/charts/icons";

export interface ActionItem {
  count: number;
  one: string;
  many: string;
  href: string;
  icon: IconName;
  tone: "warning" | "urgent" | "payment";
}

export function ActionCentre({ items }: { items: ActionItem[] }) {
  return (
    <section className="action-centre" aria-labelledby="action-centre-title">
      <h2 id="action-centre-title">Action centre</h2>
      {items.length ? <ul className="action-centre__list">
        {items.map(item => <li key={item.many}><Link href={item.href} data-tone={item.tone}>
          <ChartIcon name={item.icon} />
          <span className="action-centre__label"><strong>{item.count.toLocaleString("en-IN")}</strong><span>{item.count === 1 ? item.one : item.many}</span></span>
          <ArrowUpRight className="action-centre__arrow" size={15} aria-hidden="true" />
        </Link></li>)}
      </ul> : <p className="action-centre__empty"><ChartIcon name="check" />Nothing is waiting for you.</p>}
    </section>
  );
}
