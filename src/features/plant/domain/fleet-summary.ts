/** Every machine by category: what it is doing now and how its papers stand. Pure; each machine counts once per question. */
import { DOCUMENT_KEYS, DOCUMENTS, type DocumentKey } from "./expiry";
import { label, NONE, type PaperState, paperState, type RegisterAsset } from "./register-stats";

export const STATES = { working: "Working", breakdown: "Breakdown", idle: "Idle", unset: "Not set" } as const;
export type MachineState = keyof typeof STATES;
export const PAPER_STATES = { expired: "Expired", due: "Due soon", ok: "Valid", missing: "No date" } as const satisfies Record<PaperState, string>;
export const PAPER_KEYS = Object.keys(PAPER_STATES) as PaperState[];
export const PAPER_NAMES: Record<DocumentKey, string> = { ...DOCUMENTS, fitnessOn: "Fitness certificate", taxOn: "Road tax" };

/** The machine's latest daily entry, when there is a recent one. */
export interface LastEntry {
  date: string;
  breakdown: boolean;
  idle?: boolean;
}

/** Latest date wins; on one date breakdown wins, then working, then idle. */
export function mergeLastEntry(a: LastEntry | undefined, b: LastEntry | undefined): LastEntry | undefined {
  if (!a || (b && b.date > a.date)) return b;
  if (!b || a.date > b.date) return a;
  return { date: a.date, breakdown: a.breakdown || b.breakdown, idle: Boolean(a.idle && b.idle) };
}

/** A recent daily entry says more than the register, where the status is set by hand. */
export function machineState(registerStatus: string, last?: LastEntry): MachineState {
  if (last) return last.breakdown ? "breakdown" : last.idle ? "idle" : "working";
  const known = (Object.keys(STATES) as MachineState[]).find((key) => STATES[key].toLowerCase() === registerStatus.trim().toLowerCase());
  return known ?? "unset";
}

export interface FleetMachine extends RegisterAsset {
  state: MachineState;
  lastEntry: string | null;
  papers: Record<DocumentKey, PaperState>;
}

export const withPapers = (asset: RegisterAsset, today: string, warnBy: string) =>
  Object.fromEntries(DOCUMENT_KEYS.map((key) => [key, paperState(asset, key, today, warnBy)])) as Record<DocumentKey, PaperState>;

export interface FleetRow {
  category: string;
  total: number;
  states: Record<MachineState, number>;
  papers: Record<DocumentKey, Record<PaperState, number>>;
}

function tally(category: string, machines: readonly FleetMachine[]): FleetRow {
  const count = (is: (m: FleetMachine) => boolean) => machines.filter(is).length;
  return {
    category, total: machines.length,
    states: Object.fromEntries(Object.keys(STATES).map((s) => [s, count((m) => m.state === s)])) as FleetRow["states"],
    papers: Object.fromEntries(DOCUMENT_KEYS.map((key) => [key, Object.fromEntries(PAPER_KEYS.map((p) => [p, count((m) => m.papers[key] === p)]))])) as FleetRow["papers"],
  };
}

/** One row per category, largest first, and the total of them all. */
export function fleetSummary(machines: readonly FleetMachine[]) {
  const rows = [...Map.groupBy(machines, (m) => label(m.type))].map(([category, own]) => tally(category, own))
    .sort((a, b) => Number(a.category === NONE) - Number(b.category === NONE) || b.total - a.total || a.category.localeCompare(b.category));
  return { rows, all: tally("All machines", machines) };
}

export interface FleetFilter {
  type?: string;
  state?: string;
  doc?: string;
  paper?: string;
}

/** The machines behind one count. */
export const machinesBehind = <T extends FleetMachine>(machines: readonly T[], f: FleetFilter) =>
  machines.filter((m) => (!f.type || label(m.type) === f.type) && (!f.state || m.state === f.state)
    && (!f.paper || (f.doc ? m.papers[f.doc as DocumentKey] === f.paper : DOCUMENT_KEYS.some((key) => m.papers[key] === f.paper))));
