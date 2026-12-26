"use client";

import { useState } from "react";

const capabilities = [
  { name: "Daily diesel report", tag: "Field logging", text: "Deliveries in, litres out to each vehicle and machine, meter readings, trips and tonnes.", icon: "M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M3 20h13M7 8h5M14 11h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3" },
  { name: "Tank balance", tag: "Stock carried forward", text: "Worked out from yesterday, so nobody types an opening figure.", icon: "M4 9a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM8 6V4h8v2M7 18v2M17 18v2M4 13h16" },
  { name: "Machine register", tag: "Excel import", text: "Every vehicle and machine by site, loaded from your Excel sheet.", icon: "M3 16h11V9H9l-2 3H3zM14 12h3l4 4M6 19a2 2 0 1 0 0-.01M13 19a2 2 0 1 0 0-.01" },
  { name: "Papers due", tag: "Renewal dates", text: "Insurance, fitness, tax, permit and pollution dates before they lapse.", icon: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" },
  { name: "Charts and forecasts", tag: "Run-out date", text: "Use by site and machine, expected run-out date, and charts you build yourself.", icon: "M4 20V4M4 20h16M7 15l4-4 3 3 5-6" },
  { name: "Office check", tag: "Sign-off", text: "Submitted reports are verified, and every change is kept in the activity log.", icon: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4" },
];

/** The list of what the app does; choosing one shows its description. */
export function Capabilities() {
  const [active, setActive] = useState(0);
  const current = capabilities[active];

  return (
    <div className="lp-caps">
      <div>
        <p className="lp-kicker lp-kicker--blue">Current capabilities</p>
        <h2>What it does today</h2>
        <p className="lp-lede">One record per site, every day, built for entry on a phone.</p>
        <div className="lp-caps__detail" aria-live="polite">
          <span className="lp-kicker">{current.tag}</span>
          <p>{current.text}</p>
        </div>
      </div>
      <ul>
        {capabilities.map((c, i) => (
          <li key={c.name}>
            <button type="button" aria-pressed={i === active} onClick={() => setActive(i)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={c.icon} /></svg>
              <span>{c.name}</span>
              <b aria-hidden="true">→</b>
            </button>
            {i === active && <p className="lp-caps__inline">{c.text}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
