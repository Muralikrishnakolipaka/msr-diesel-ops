/** Daily roster coverage. A line's status is evidence for that day, not an edit to the machine register. */
import { crusherNameKey, hasSerial, registrationKey, type VehicleIdentity, type VehicleCategory } from "./report";

export const NO_WORK = "No Work";
export const isNoWork = (remarks: string) => remarks.trim().replace(/\s+/g, " ").toLowerCase() === "no work";
const isWorking = (remarks: string) => remarks.trim().toLowerCase() === "working";
type Reading = number | { toString(): string } | null | undefined;
export type DprLine = VehicleIdentity & {
  vehicleCategory?: VehicleCategory | null;
  remarks: string;
  breakdown: boolean;
  startMeter: Reading;
  closeMeter: Reading;
  run: Reading;
  trips: Reading;
  tonnage: Reading;
  holes: Reading;
};
export interface AssignedMachine {
  id: number;
  typeId: number | null;
  registration: string;
  label: string;
  type?: string;
}

export function hasWork(line: DprLine): boolean {
  const run = line.startMeter != null && line.closeMeter != null
    ? Number(line.closeMeter) - Number(line.startMeter) : Number(line.run ?? 0);
  return [run, line.trips, line.tonnage, line.holes].some(value => Number(value ?? 0) > 0);
}

/** Stable IDs take precedence; unique registration matches cover old manually entered lines. */
export function assignedEntry<T extends VehicleIdentity>(machine: AssignedMachine, roster: readonly AssignedMachine[], lines: readonly T[]): T | undefined {
  const linked = lines.find(line => line.assetId === machine.id && (!line.crusherRole || line.crusherRole === "fuel"));
  if (linked) return linked;
  if (!hasSerial(machine.registration)) return;
  const serial = registrationKey(machine.registration);
  if (roster.filter(a => hasSerial(a.registration) && registrationKey(a.registration) === serial).length !== 1) return;
  return lines.find(line => line.assetId == null && !line.crusherRole && hasSerial(line.registration) && registrationKey(line.registration) === serial);
}

/** Fuel belongs to the linked crusher group; any of its components can establish work. */
function workInEntry(line: DprLine, lines: readonly DprLine[]) {
  if (line.crusherRole !== "fuel" || !line.crusherGroup) return hasWork(line);
  const name = crusherNameKey(line.crusherGroup);
  return lines.some(l => l.crusherRole && l.crusherGroup && crusherNameKey(l.crusherGroup) === name && hasWork(l));
}

export function entryProblem(line: DprLine, lines: readonly DprLine[]): string | null {
  const work = workInEntry(line, lines);
  if (isNoWork(line.remarks)) {
    if (line.breakdown || work) return "No Work cannot be combined with breakdown or positive work figures.";
    return null;
  }
  if (line.breakdown || work || isWorking(line.remarks)) return null;
  return "Enter work figures, mark Breakdown, or enter No Work in Remarks. If work was not measured, enter Working.";
}

export function dprCoverage(roster: readonly AssignedMachine[], lines: readonly DprLine[]) {
  const entries = roster.map(machine => {
    const line = assignedEntry(machine, roster, lines);
    const problem = !line ? "Missing vehicle entry." : !line.vehicleCategory ? "Select Own or Hire." : entryProblem(line, lines);
    return { machine, line, problem };
  });
  const incomplete = entries.filter(e => e.problem !== null);
  return { entries, incomplete, total: entries.length, accounted: entries.length - incomplete.length };
}
