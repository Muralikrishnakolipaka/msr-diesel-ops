import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { customFor, listFields } from "@/features/fields/application/fields";
import { type AccessScope, coversSites, Refused, requirePermission } from "@/features/identity/domain/access";
import { STATUSES, VEHICLE_TYPES } from "@/features/operations/domain/lists";
import { addDays, isDate, today } from "@/features/operations/domain/report";
import { DOCUMENT_KEYS, type DocumentKey, dueDocuments } from "../domain/expiry";
import { getSettings } from "@/features/settings/application/settings";

const MAX_AT_ONCE = 50;

export const toDate = (date: string | null) => (date ? new Date(`${date}T00:00:00Z`) : null);
export const fromDate = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

/** Machines the actor may see: their sites' machines. Unplaced ones are for people with all sites. */
const scoped = (actor: AccessScope): Prisma.AssetWhereInput => (actor.sites === "all" ? {} : { siteId: { in: [...actor.sites] } });

function requireSite(actor: AccessScope, siteId: number | null) {
  if (actor.sites !== "all" && (siteId === null || !coversSites(actor, [siteId]))) throw new Refused("Choose one of your sites.");
}

const include = { type: true, status: true, site: true } satisfies Prisma.AssetInclude;
type Stored = Prisma.AssetGetPayload<{ include: typeof include }>;

function present(a: Stored) {
  const dates = Object.fromEntries(DOCUMENT_KEYS.map((key) => [key, fromDate(a[key])])) as Record<DocumentKey, string | null>;
  return {
    ...dates,
    id: a.id, version: a.version, typeId: a.typeId, type: a.type?.label ?? "", make: a.make, model: a.model,
    registration: a.registration ?? "", chassis: a.chassis, engine: a.engine, year: a.year, owner: a.owner,
    siteId: a.siteId, site: a.site?.name ?? "", statusId: a.statusId, status: a.status?.label ?? "", statusReason: a.statusReason,
    remarks: a.remarks, registeredOn: fromDate(a.registeredOn), taxLifetime: a.taxLifetime,
    soldOn: fromDate(a.soldOn), retired: a.retiredAt !== null, custom: (a.custom ?? {}) as Record<string, string>,
  };
}

export type AssetView = ReturnType<typeof present>;

export interface AssetFilter {
  siteId?: number;
  typeId?: number;
  statusId?: number;
  search?: string;
  gone?: boolean;
}

export async function listAssets(db: PrismaClient, actor: AccessScope, filter: AssetFilter = {}) {
  requirePermission(actor, "asset.view");
  const search = filter.search?.trim().slice(0, 40);
  const assets = await db.asset.findMany({
    where: {
      AND: [
        scoped(actor),
        { siteId: filter.siteId, typeId: filter.typeId, statusId: filter.statusId },
        filter.gone ? { OR: [{ soldOn: { not: null } }, { retiredAt: { not: null } }] } : { soldOn: null, retiredAt: null },
        search ? { OR: [{ registration: { contains: search } }, { make: { contains: search } }, { model: { contains: search } }] } : {},
      ],
    },
    include,
    orderBy: [{ siteId: "asc" }, { typeId: "asc" }, { registration: "asc" }],
    take: 1000,
  });
  return assets.map(present);
}

async function findOwn(db: PrismaClient | Prisma.TransactionClient, actor: AccessScope, id: number) {
  const asset = await db.asset.findFirst({ where: { AND: [{ id }, scoped(actor)] }, include });
  if (!asset) throw new Refused("That machine is not at one of your sites.");
  return asset;
}

export async function getAsset(db: PrismaClient, actor: AccessScope, id: number) {
  requirePermission(actor, "asset.view");
  const asset = present(await findOwn(db, actor, id));
  const moves = await db.assetAssignment.findMany({ where: { assetId: id }, include: { site: true }, orderBy: { id: "desc" } });
  return {
    asset,
    moves: moves.map((m) => ({ id: m.id, site: m.site?.name ?? "No site", from: fromDate(m.fromDate)!, to: fromDate(m.toDate), by: m.movedBy })),
  };
}

const text = (max: number) => z.string().trim().max(max);
const date = z.string().refine((v) => v === "" || isDate(v), "Enter a real date.").transform((v) => v || null);

export const assetInput = z.object({
  typeId: z.number().int("Choose the machine type."),
  make: text(80), model: text(160), registration: text(40), chassis: text(60), engine: text(60),
  year: z.number().int().min(1950, "Check the year.").max(2100, "Check the year.").nullable(),
  owner: text(120),
  statusId: z.number().int().nullable(),
  statusReason: text(300), remarks: text(500),
  registeredOn: date, insuranceOn: date, fitnessOn: date, taxOn: date, permitOn: date, pollutionOn: date,
  taxLifetime: z.boolean(),
  custom: z.record(z.string(), z.string().max(300)),
});

async function checkLists(tx: Prisma.TransactionClient, typeId: number, statusId: number | null) {
  const type = await tx.listItem.findFirst({ where: { id: typeId, listKey: VEHICLE_TYPES } });
  const status = statusId === null || (await tx.listItem.findFirst({ where: { id: statusId, listKey: STATUSES } }));
  if (!type || !status) throw new Refused("Unknown machine type or status.");
}

const auditable = (a: AssetView) => Object.fromEntries(Object.entries(a).filter(([key, v]) => key !== "version" && v !== null && v !== "")) as Prisma.InputJsonObject;

async function write(
  tx: Prisma.TransactionClient,
  actor: AccessScope,
  id: number | null,
  input: z.output<typeof assetInput>,
  options: { siteId?: number | null; version?: number },
) {
  await checkLists(tx, input.typeId, input.statusId);
  const before = id === null ? null : await findOwn(tx, actor, id);
  if (before && before.version !== options.version) throw new Refused("Someone else changed this machine. Reload the page.");
  const data = {
    ...input,
    custom: customFor(await listFields(tx), "asset", input.custom, before?.custom),
    registeredOn: toDate(input.registeredOn),
    ...(Object.fromEntries(DOCUMENT_KEYS.map((key) => [key, toDate(input[key])])) as Record<DocumentKey, Date | null>),
  };
  let saved: Stored;
  if (before) {
    saved = await tx.asset.update({ where: { id: before.id }, data: { ...data, version: { increment: 1 } }, include });
  } else {
    const siteId = options.siteId ?? null;
    requireSite(actor, siteId);
    saved = await tx.asset.create({ data: { ...data, siteId }, include });
    await tx.assetAssignment.create({ data: { assetId: saved.id, siteId, fromDate: toDate(today())!, movedBy: actor.userName } });
  }
  await record(tx, {
    actor, action: before ? "asset.changed" : "asset.added", subjectType: "asset", subjectId: String(saved.id), siteId: saved.siteId ?? undefined,
    before: before ? auditable(present(before)) : undefined, after: auditable(present(saved)),
  });
  return saved.id;
}

/** Adds a machine at `siteId`, or changes one. A machine changes site only through moveAsset(). */
export async function saveAsset(
  db: PrismaClient,
  actor: AccessScope,
  id: number | null,
  raw: z.input<typeof assetInput>,
  options: { siteId?: number | null; version?: number } = {},
) {
  requirePermission(actor, "asset.manage");
  const input = assetInput.parse(raw);
  return db.$transaction((tx) => write(tx, actor, id, input, options));
}

/** Adds several machines at one site. All are saved or none, and a refusal names the row. */
export async function addAssets(db: PrismaClient, actor: AccessScope, raw: z.input<typeof assetInput>[], siteId: number | null) {
  requirePermission(actor, "asset.manage");
  if (raw.length === 0 || raw.length > MAX_AT_ONCE) throw new Refused(`Add between 1 and ${MAX_AT_ONCE} machines at a time.`);
  const named = (row: number, message: string) => new Refused(`Row ${row + 1}: ${message}`);
  const inputs = raw.map((one, row) => {
    const parsed = assetInput.safeParse(one);
    if (!parsed.success) throw named(row, parsed.error.issues[0].message);
    return parsed.data;
  });
  return db.$transaction(async (tx) => {
    const ids: number[] = [];
    for (const [row, input] of inputs.entries()) {
      try {
        ids.push(await write(tx, actor, null, input, { siteId }));
      } catch (error) {
        throw error instanceof Refused ? named(row, error.message) : error;
      }
    }
    return ids.length;
  });
}

export async function moveAsset(db: PrismaClient, actor: AccessScope, id: number, siteId: number | null, on: string) {
  requirePermission(actor, "asset.manage");
  requireSite(actor, siteId);
  if (!isDate(on) || on > today()) throw new Refused("Give the date it moved, today or earlier.");
  await db.$transaction(async (tx) => {
    const asset = await findOwn(tx, actor, id);
    if (asset.soldOn || asset.retiredAt) throw new Refused("This machine is no longer in use.");
    if (asset.siteId === siteId) throw new Refused("It is already there.");
    const current = await tx.assetAssignment.findFirst({ where: { assetId: id, toDate: null } });
    if (current && toDate(on)! < current.fromDate) throw new Refused(`It has been where it is since ${fromDate(current.fromDate)}; choose that date or later.`);
    await tx.assetAssignment.updateMany({ where: { assetId: id, toDate: null }, data: { toDate: toDate(on) } });
    await tx.assetAssignment.create({ data: { assetId: id, siteId, fromDate: toDate(on)!, movedBy: actor.userName } });
    await tx.asset.update({ where: { id }, data: { siteId, version: { increment: 1 } } });
    await record(tx, {
      actor, action: "asset.moved", subjectType: "asset", subjectId: String(id), subjectName: asset.registration || undefined, siteId: siteId ?? undefined,
      before: { siteId: asset.siteId }, after: { siteId, on },
    });
  });
}

/** Sold and retired machines stay in the register, out of the working lists. */
export async function disposeAsset(db: PrismaClient, actor: AccessScope, id: number, how: "sold" | "retired" | "back", on: string) {
  requirePermission(actor, "asset.manage");
  if (how === "sold" && (!isDate(on) || on > today())) throw new Refused("Give the date it was sold, today or earlier.");
  await db.$transaction(async (tx) => {
    const asset = await findOwn(tx, actor, id);
    const inUse = !asset.soldOn && !asset.retiredAt;
    if (inUse === (how === "back")) throw new Refused(inUse ? "This machine is already in use." : "This machine is no longer in use.");
    const data = { soldOn: how === "sold" ? toDate(on) : null, retiredAt: how === "retired" ? new Date() : null };
    // Its time at the site ends when it leaves use, and starts again if it comes back.
    if (how === "back") {
      await tx.assetAssignment.create({ data: { assetId: id, siteId: asset.siteId, fromDate: toDate(today())!, movedBy: actor.userName } });
    } else {
      const current = await tx.assetAssignment.findFirst({ where: { assetId: id, toDate: null } });
      const left = toDate(how === "sold" ? on : today())!;
      // A sale dated before the register knew where it was cannot end that stay before it began.
      if (current) await tx.assetAssignment.update({ where: { id: current.id }, data: { toDate: left < current.fromDate ? current.fromDate : left } });
    }
    await tx.asset.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
    await record(tx, { actor, action: `asset.${how === "back" ? "restored" : how}`, subjectType: "asset", subjectId: String(id), subjectName: asset.registration || undefined, siteId: asset.siteId ?? undefined, after: how === "sold" ? { on } : undefined });
  });
}

export async function expiringDocuments(db: PrismaClient, actor: AccessScope) {
  const assets = await listAssets(db, actor);
  const warnBy = addDays(today(), (await getSettings(db)).warningDays);
  return assets
    .flatMap((a) => dueDocuments({ ...a, taxOn: a.taxLifetime ? null : a.taxOn }, today(), warnBy).map((due) => ({ ...due, asset: a })))
    .sort((a, b) => a.date.localeCompare(b.date));
}
