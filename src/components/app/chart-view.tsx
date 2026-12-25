/** Draws a chart's points. Every value is also in text, so colour is never the only carrier. */
import { type ChartDefinition, type Point, TIME_GROUPS, topWithOther } from "@/features/analytics/domain/chart";
import { change } from "@/features/analytics/domain/stats";

export const figure = (value: number | null) => (value === null ? "Not enough data" : value.toLocaleString("en-IN", { maximumFractionDigits: 2 }));

export function Tile({ label, value, before, note }: { label: string; value: number | null; before?: number | null; note?: string }) {
  const moved = change(value, before ?? null);
  return (
    <div className="tile">
      <p className="tile__label">{label}</p>
      <p className={value === null ? "tile__none" : "tile__value"}>{figure(value)}</p>
      {moved !== null && <p className="hint">{moved === 0 ? "Same as" : `${moved > 0 ? "Up" : "Down"} ${Math.abs(moved)}% on`} the period before</p>}
      {note && <p className="hint">{note}</p>}
    </div>
  );
}

function Table({ points }: { points: Point[] }) {
  return (
    <div className="scroll">
      <table className="table">
        <tbody>{points.map((p) => <tr key={p.label}><th scope="row">{p.label}</th><td>{figure(p.value)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function Bars({ points }: { points: Point[] }) {
  const largest = Math.max(...points.map((p) => Math.abs(p.value)), 1);
  return (
    <ul className="bars">
      {points.map((p) => (
        <li key={p.label}>
          <span>{p.label}</span>
          <strong>{figure(p.value)}</strong>
          <i style={{ width: `${(Math.abs(p.value) / largest) * 100}%` }} aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
}

function Line({ points, label }: { points: Point[]; label: string }) {
  const high = Math.max(...points.map((p) => p.value), 0);
  const low = Math.min(...points.map((p) => p.value), 0);
  const x = (i: number) => (points.length === 1 ? 300 : 8 + (i / (points.length - 1)) * 584);
  const y = (v: number) => 172 - ((v - low) / (high - low || 1)) * 160;
  return (
    <>
      <p className="hint">Highest {figure(high)}</p>
      <svg className="line" viewBox="0 0 600 180" role="img" aria-label={`${label}, ${points[0].label} to ${points[points.length - 1].label}`}>
        <path className="line__base" d={`M0 ${y(0)}H600`} />
        <polyline points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} />
        {points.map((p, i) => <circle key={p.label} cx={x(i)} cy={y(p.value)} r="5"><title>{`${p.label}: ${figure(p.value)}`}</title></circle>)}
      </svg>
      <p className="line__ends"><span>{points[0].label}</span><span>{points[points.length - 1].label}</span></p>
      <details className="more"><summary>Show the figures</summary><Table points={points} /></details>
    </>
  );
}

function Donut({ points }: { points: Point[] }) {
  const slices = topWithOther(points.filter((p) => p.value > 0), 6);
  const total = slices.reduce((sum, p) => sum + p.value, 0);
  if (!total) return <p className="hint">Nothing to split.</p>;
  const shares = slices.map((p) => (p.value / total) * 100);
  return (
    <div className="donut">
      <svg viewBox="0 0 42 42" aria-hidden="true">
        {slices.map((p, i) => {
          const share = shares[i];
          // Begin at twelve o'clock, after the slices before this one.
          const offset = 25 - shares.slice(0, i).reduce((sum, s) => sum + s, 0);
          return (
            <circle key={p.label} cx="21" cy="21" r="15.915" pathLength="100" stroke={`var(--series-${i + 1})`}
              strokeDasharray={`${Math.max(share - 0.6, 0.1)} ${100 - Math.max(share - 0.6, 0.1)}`} strokeDashoffset={offset}>
              <title>{`${p.label}: ${figure(p.value)}`}</title>
            </circle>
          );
        })}
      </svg>
      <ul>
        {slices.map((p, i) => (
          <li key={p.label}><i style={{ background: `var(--series-${i + 1})` }} aria-hidden="true" />{p.label}: <strong>{figure(p.value)}</strong> ({Math.round((p.value / total) * 100)}%)</li>
        ))}
      </ul>
    </div>
  );
}

export function ChartView({ name, definition, points, before }: { name: string; definition: ChartDefinition; points: Point[]; before: number | null }) {
  if (definition.shape === "tile") return <Tile label={name} value={points[0]?.value ?? null} before={before} />;
  // Time runs on for ever; keep the newest. Everything else keeps the largest.
  const shown = TIME_GROUPS.includes(definition.group) ? points : points.slice(0, 50);
  return (
    <figure className="card chart">
      <figcaption>{name}</figcaption>
      {shown.length === 0 ? <p className="hint">Not enough data</p>
        : definition.shape === "bar" ? <Bars points={topWithOther(shown, 15)} />
        : definition.shape === "line" ? <Line points={shown} label={name} />
        : definition.shape === "donut" ? <Donut points={shown} />
        : <Table points={shown} />}
    </figure>
  );
}
