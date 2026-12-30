import type { PrismaClient } from "@/generated/prisma/client";
import { Refused } from "@/features/identity/domain/access";
import { dprCoverage, isNoWork, entryProblem, type DprLine } from "../domain/dpr";
import type { Tx } from "./stock-ledger";

/** Assignment intervals are [fromDate, toDate). Legacy assets without assignment rows use the register. */
export async function assignedMachines(db: PrismaClient | Tx, siteId: number, date: string) {
  const on = new Date(`${date}T00:00:00Z`);
  const assets = await db.asset.findMany({
    where: { OR: [
      { assignments: { some: { siteId, fromDate: { lte: on }, OR: [{ toDate: null }, { toDate: { gt: on } }] } } },
      { siteId, soldOn: null, retiredAt: null, assignments: { none: {} } },
    ] },
    include: { type: true },
    orderBy: [{ typeId: "asc" }, { registration: "asc" }, { id: "asc" }],
  });
  return assets.map(a => ({
    id: a.id, typeId: a.typeId, type: a.type?.label ?? "",
    registration: a.registration ?? "", name: [a.make, a.model].filter(Boolean).join(" "),
    label: [a.type?.label || [a.make, a.model].filter(Boolean).join(" ") || "Machine", a.registration || a.chassis || a.model || `#${a.id}`].filter(Boolean).join(" — "),
  }));
}

export async function requireDprCoverage(tx: Tx, siteId: number, date: string, lines: readonly DprLine[]) {
  const roster = await assignedMachines(tx, siteId, date);
  const { incomplete } = dprCoverage(roster, lines);
  if (incomplete.length) {
    const first = incomplete.slice(0, 4).map(e => `${e.machine.label}: ${e.problem}`).join(" ");
    throw new Refused(`Complete all assigned vehicles before submitting (${incomplete.length} remaining). ${first}${incomplete.length > 4 ? "…" : ""}`);
  }
  // Explicit No Work may never contradict recorded work, even for a manual entry.
  for (const [index, line] of lines.entries()) {
    if (isNoWork(line.remarks) && entryProblem(line, lines)) throw new Refused(`Line ${index + 1}: ${entryProblem(line, lines)}`);
  }
}
