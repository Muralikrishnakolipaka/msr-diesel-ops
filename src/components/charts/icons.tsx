const ICONS = {
  fuel: "M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3 20h13M8 8h3M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3",
  machine: "M3 7h11v10H3zM14 10h4l3 3v4h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  site: "M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM12 10h.01",
  paper: "M6 3.5h8l4 4V20H6zM14 3.5V8h4M9 12h6M9 15.5h6",
  alert: "M12 4 2.5 20h19zM12 10v4m0 3h.01",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  received: "M12 4v11m-4-4 4 4 4-4M5 20h14",
  check: "m5 12.5 4.5 4.5L19 7.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3.5 2",
  rupee: "M7 5h10M7 9h10M7 5h3a4 4 0 0 1 0 8H7l7 6",
  bars: "M5 20v-8m7 8V4m7 16v-5",
  gauge: "M4 18a9 9 0 1 1 16 0M12 14l4-5",
} as const;
export type IconName = keyof typeof ICONS;

export const ChartIcon = ({ name }: { name: IconName }) => (
  <span className="chart-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={ICONS[name]} /></svg></span>
);
