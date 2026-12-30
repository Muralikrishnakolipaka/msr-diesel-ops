/** ₹ in thousands, lakh and crore, for headline figures. */
export function rupeesShort(value: number): string {
  const [by, unit] = value >= 1e7 ? [1e7, " Cr"] : value >= 1e5 ? [1e5, " L"] : value >= 1e3 ? [1e3, "K"] : [1, ""];
  return `₹${new Intl.NumberFormat("en-IN", { maximumFractionDigits: by === 1 ? 0 : 2 }).format(value / by)}${unit}`;
}
