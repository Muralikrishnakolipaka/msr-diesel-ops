export const figure = (value: number | null) => (value === null ? "Not enough data" : value.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
export const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
