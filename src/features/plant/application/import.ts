import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { STATUSES, VEHICLE_TYPES } from "@/features/operations/domain/lists";
import { today } from "@/features/operations/domain/report";
import { fingerprint, type ImportRow, readRegister, type SheetCell } from "../domain/register";
import { fromDate, toDate } from "./assets";

export interface Workbook {
  sheet: string;
  data: SheetCell[][];
}

export interface ImportOptions {
  sheet?: string;
  /** Import rows that have problems too, leaving what could not be read empty. */
  withProblems: boolean;
  createSites: boolean;
  commit: boolean;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const siteCode = (name: string, taken: Set<string>) => {
  const base = name.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8).padEnd(2, "X");
  let code = base;
  for (let n = 2; taken.has(code); n++) code = `${base}${n}`;
  taken.add(code);
  return code;
};

function chooseSheet(book: Workbook[], wanted?: string) {
  const readable = book.flatMap((s) => {
    const rows = readRegister(s.data);
    return rows?.length ? [{ sheet: s.sheet, rows }] : [];
  });
  const chosen =
    readable.find((s) => s.sheet === wanted) ?? (wanted ? undefined : (readable.find((s) => same(s.sheet, "Master Data")) ?? readable[0]));
  if (!chosen) throw new Refused("No sheet with a \"Machine Type\" heading and machines under it was found.");
  return { chosen, sheets: readable.map((s) => s.sheet) };
}

/** Reads the register and, when asked to commit, writes it. The preview is the same work without the writing. */
export async function importRegister(db: PrismaClient, actor: AccessScope, book: Workbook[], options: ImportOptions) {
  requirePermission(actor, "asset.manage");
  if (actor.sites !== "all") throw new Refused("Importing needs access to all sites.");
  const { chosen, sheets } = chooseSheet(book, options.sheet);
  if (chosen.rows.length > 5000) throw new Refused("Import at most 5000 machines at a time.");

  return db.$transaction(
    async (tx) => {
      const sites = await tx.site.findMany();
      const items = await tx.listItem.findMany({ where: { listKey: { in: [VEHICLE_TYPES, STATUSES] } } });
      const stored = await tx.asset.findMany({ include: { type: true } });
      const known = new Set(
        stored
          .map((a) => fingerprint({ ...a, type: a.type?.label ?? "" }))
          .filter((key): key is string => key !== null),
      );

      const siteOf = (name: string) => sites.find((s) => same(s.name, name));
      const itemOf = (key: string, label: string) => items.find((i) => i.listKey === key && same(i.label, label));
      const newSites = [...new Map(chosen.rows.filter((r) => r.site && !siteOf(r.site)).map((r) => [r.site.toLowerCase(), r.site])).values()];
      const newTypes = [...new Map(chosen.rows.filter((r) => r.type && !itemOf(VEHICLE_TYPES, r.type)).map((r) => [r.type.toLowerCase(), r.type])).values()];

      const present: ImportRow[] = [];
      const skipped: ImportRow[] = [];
      const ready: ImportRow[] = [];
      for (const row of chosen.rows) {
        const problems = [...row.problems];
        if (row.site && !siteOf(row.site) && !options.createSites) problems.push(`Unknown site "${row.site}".`);
        if (row.status && !itemOf(STATUSES, row.status)) problems.push(`Unknown status "${row.status}".`);
        const checked = { ...row, problems };
        const key = fingerprint(row);
        if (key !== null && known.has(key)) present.push(checked);
        else if (problems.length && !options.withProblems) skipped.push(checked);
        else ready.push(checked);
      }

      const summary = {
        sheet: chosen.sheet, sheets, total: chosen.rows.length, adding: ready.length, alreadyThere: present.length, skipped: skipped.length,
        newSites, newTypes,
        /** Left out only until their sites are added. */
        needSites: options.createSites || options.withProblems ? 0 : skipped.filter((r) => r.site && !siteOf(r.site)).length,
        rows: ([[ready, "add"], [skipped, "left out"], [present, "already there"]] as const)
          .flatMap(([rows, result]) => rows.map((r) => ({ row: r.row, machine: [r.type, r.registration].filter(Boolean).join(" "), site: r.site, result, problems: r.problems })))
          .sort((a, b) => a.row - b.row),
      };
      if (!options.commit) return summary;

      if (options.createSites) {
        if (newSites.length) requirePermission(actor, "site.manage");
        const codes = new Set(sites.map((s) => s.code));
        for (const name of newSites) sites.push(await tx.site.create({ data: { name, code: siteCode(name, codes) } }));
      }
      for (const label of newTypes) items.push(await tx.listItem.create({ data: { listKey: VEHICLE_TYPES, label } }));

      for (const r of ready) {
        const siteId = siteOf(r.site)?.id ?? null;
        const asset = await tx.asset.create({
          data: {
            typeId: itemOf(VEHICLE_TYPES, r.type)?.id ?? null, statusId: itemOf(STATUSES, r.status)?.id ?? null, siteId,
            make: r.make, model: r.model, registration: r.registration, chassis: r.chassis, engine: r.engine, year: r.year,
            owner: r.owner, statusReason: r.reason, remarks: r.remarks, taxLifetime: r.taxLifetime, registeredOn: toDate(r.registeredOn),
            insuranceOn: toDate(r.dates.insuranceOn), fitnessOn: toDate(r.dates.fitnessOn), taxOn: toDate(r.dates.taxOn),
            permitOn: toDate(r.dates.permitOn), pollutionOn: toDate(r.dates.pollutionOn),
          },
        });
        await tx.assetAssignment.create({ data: { assetId: asset.id, siteId, fromDate: toDate(today())!, movedBy: actor.userName } });
      }
      await record(tx, {
        actor, action: "asset.imported", subjectType: "asset", subjectId: fromDate(new Date())!,
        after: { sheet: chosen.sheet, added: ready.length, skipped: skipped.length, newSites, newTypes },
      });
      return summary;
    },
    { timeout: 60_000 },
  );
}
