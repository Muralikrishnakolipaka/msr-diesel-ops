import Link from "next/link";
import { change } from "@/features/analytics/domain/stats";
import { figure } from "./figure";

const ICONS = {
  fuel: "M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3 20h13M8 8h3M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3",
  machine: "M3 7h11v10H3zM14 10h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  site: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM12 10h.01",
  paper: "M6 3.5h8l4 4V20H6zM14 3.5V8h4M9 12h6M9 15.5h6",
  alert: "M12 4 2.5 20h19zM12 10v4m0 3h.01",
  trend: "M4 19V5m0 14h16M7 15l4-4 3 2 5-6",
} as const;

interface Props {
  label: string;
  value: number | null;
  before?: number | null;
  note?: string;
  icon?: keyof typeof ICONS;
  href?: string;
}

export function Tile({ label, value, before, note, icon = "trend", href }: Props) {
  const moved = change(value, before ?? null);
  const body = (
    <>
      <p className="tile__label">
        <span className="tile__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg></span>
        {label}
      </p>
      <p className={value === null ? "tile__none" : "tile__value"}>{figure(value)}</p>
      {moved !== null && <p className="tile__delta">{moved === 0 ? "No change" : `${moved > 0 ? "▲" : "▼"} ${Math.abs(moved)}%`} <span>on the period before</span></p>}
      {note && <p className="tile__note">{note}</p>}
    </>
  );
  return href ? <Link className="tile" href={href}>{body}</Link> : <div className="tile">{body}</div>;
}
