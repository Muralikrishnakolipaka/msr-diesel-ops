"use client";

import { useState } from "react";
import { closingStock, daysOfCover } from "@/features/operations/domain/stock";

const TANK_LITRES = 6000;
const fields = [
  { key: "opening", label: "In the tank this morning", max: 4000 },
  { key: "received", label: "Diesel in today", max: 2000 },
  { key: "used", label: "Used today", max: 3000 },
] as const;

const litres = (n: number) => `${n.toLocaleString("en-IN")} L`;

export function TankDemo() {
  const [day, setDay] = useState({ opening: 2400, received: 1000, used: 900 });
  const left = closingStock(day);
  const cover = daysOfCover(left, day.used);
  const short = left < 0;
  const level = Math.min(1, Math.max(0, left / TANK_LITRES));

  return (
    <div className="tank" data-ui>
      <div className="tank__inputs">
        {fields.map((f) => (
          <label key={f.key} className="tank__field">
            <span>
              {f.label}
              <output>{litres(day[f.key])}</output>
            </span>
            <input
              type="range"
              min={0}
              max={f.max}
              step={50}
              value={day[f.key]}
              aria-valuetext={litres(day[f.key])}
              onChange={(e) => setDay({ ...day, [f.key]: Number(e.target.value) })}
            />
          </label>
        ))}
      </div>
      <div className={short ? "tank__result tank__result--short" : "tank__result"}>
        <div className="tank__level" style={{ transform: `scaleY(${level})` }} aria-hidden="true" />
        <div className="tank__figure" role="status">
          <span>{short ? "Short by" : "Left in tank"}</span>
          <strong>{litres(Math.abs(left))}</strong>
          <span>
            {short
              ? "More was used than was there. Check the figures."
              : cover === null
                ? "No use today, so no run-out estimate."
                : cover === 0
                  ? "Less than a day at today's use."
                  : `About ${cover} ${cover === 1 ? "day" : "days"} at today's use.`}
          </span>
        </div>
      </div>
      <p className="tank__note">Illustrative data. Try the sliders.</p>
    </div>
  );
}
