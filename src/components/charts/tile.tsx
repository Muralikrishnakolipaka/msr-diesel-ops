import Link from "next/link";
import { change } from "@/features/analytics/domain/stats";
import { figure } from "./figure";
import { ChartIcon, type IconName } from "./icons";

interface Props {
  label: string;
  value: number | null;
  before?: number | null;
  note?: string;
  icon?: IconName;
  href?: string;
}

export function Tile({ label, value, before, note, icon = "trend", href }: Props) {
  const moved = change(value, before ?? null);
  const body = (
    <>
      <p className="tile__label">
        <ChartIcon name={icon} />
        {label}
      </p>
      <p className={value === null ? "tile__none" : "tile__value"}>{figure(value)}</p>
      {moved !== null && <p className="tile__delta">{moved === 0 ? "No change" : `${moved > 0 ? "▲" : "▼"} ${Math.abs(moved)}%`} <span>on the last period</span></p>}
      {note && <p className="tile__note">{note}</p>}
    </>
  );
  return href ? <Link className="tile" href={href}>{body}</Link> : <div className="tile">{body}</div>;
}
