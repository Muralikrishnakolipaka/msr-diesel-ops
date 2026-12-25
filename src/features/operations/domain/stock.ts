/** Pure stock arithmetic. Works in millilitres so litres never drift as floats. */

export interface DayStock {
  opening: number;
  received: number;
  used: number;
}

const toMl = (litres: number) => Math.round(litres * 1000);

/** Litres left in the tank. Negative means more was issued than was there. */
export function closingStock({ opening, received, used }: DayStock): number {
  return (toMl(opening) + toMl(received) - toMl(used)) / 1000;
}

/** Whole days the stock lasts at this daily use, or null when there is no use to divide by. */
export function daysOfCover(left: number, dailyUse: number): number | null {
  if (dailyUse <= 0) return null;
  return Math.max(0, Math.floor(left / dailyUse));
}
