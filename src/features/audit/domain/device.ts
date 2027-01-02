/** Where a change came from, as far as the server can tell. Taken from the request, never from a form. */
export interface Origin {
  address?: string;
  device?: string;
}

const BROWSERS: [RegExp, string][] = [
  [/EdgA?\/|EdgiOS\//, "Edge"], [/SamsungBrowser\//, "Samsung Internet"], [/OPR\//, "Opera"],
  [/Firefox\/|FxiOS\//, "Firefox"], [/Chrome\/|CriOS\//, "Chrome"], [/Safari\//, "Safari"],
];
// An iPad calls itself a Mac, so the two cannot be told apart.
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"], [/iPad/, "iPad"], [/Android/, "Android"], [/Windows/, "Windows"],
  [/Macintosh/, "Mac or iPad"], [/CrOS/, "Chromebook"], [/Linux/, "Linux"],
];

/** "Chrome on Android". What the browser says of itself, so a hint and not proof. */
export function deviceName(userAgent: string | null | undefined): string | undefined {
  if (!userAgent) return undefined;
  const find = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(userAgent))?.[1];
  const [browser, system] = [find(BROWSERS), find(SYSTEMS)];
  if (!browser && !system) return "Unknown device";
  return `${browser ?? "Unknown browser"} on ${system ?? "unknown device"}`;
}
