import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { record } from "@/features/audit/application/record";
import { type AccessScope, Refused, requirePermission } from "@/features/identity/domain/access";
import { driveStorage } from "@/infrastructure/storage/drive";
import { assertSafeEndpoint } from "@/infrastructure/storage/safe-url";
import { s3Storage, type S3Settings } from "@/infrastructure/storage/s3";
import { open, seal } from "@/infrastructure/secret-box";
import type { Storage } from "./storage";

export type Kind = "s3" | "gdrive";
export const KIND_NAMES: Record<Kind, string> = { s3: "S3 storage", gdrive: "Google Drive" };

const name = (label: string, pattern = /^[A-Za-z0-9._-]+$/) => z.string().trim().regex(pattern, `Check the ${label}.`).max(200);

export const s3Input = z.object({
  endpoint: z.string().trim().url("Enter the storage address, such as https://s3.ap-south-1.amazonaws.com."),
  region: name("region"),
  bucket: name("bucket name"),
  prefix: z.string().trim().regex(/^([A-Za-z0-9._-]+\/)*$/, "A folder ends with / and has no spaces.").max(200),
  accessKeyId: name("access key id"),
  secretAccessKey: z.string().trim().max(200),
  enabled: z.boolean(),
});

export const driveInput = z.object({
  clientId: name("client id"),
  clientSecret: z.string().trim().max(200),
  enabled: z.boolean(),
});

interface DriveSecrets {
  clientSecret: string;
  refreshToken?: string;
}

/** What the screen may show: settings, never secrets. */
export async function listDestinations(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "backup.manage");
  const rows = await db.backupDestination.findMany();
  const find = (kind: Kind) => rows.find((r) => r.kind === kind);
  const s3 = find("s3");
  const drive = find("gdrive");
  return {
    s3: s3 ? { ...(s3.config as unknown as S3Settings), enabled: s3.enabled } : null,
    gdrive: drive
      ? { clientId: (drive.config as { clientId: string }).clientId, connected: (drive.config as { connected: boolean }).connected, enabled: drive.enabled }
      : null,
  };
}

const saved = (actor: AccessScope, kind: Kind, after: object, before?: { config: unknown; enabled: boolean } | null) =>
  ({ actor, action: "backup.destination_saved", subjectType: "backup_destination", subjectId: kind, before: before ? { ...(before.config as object), enabled: before.enabled } : undefined, after }) as const;

export async function saveS3(db: PrismaClient, actor: AccessScope, raw: z.input<typeof s3Input>) {
  requirePermission(actor, "backup.manage");
  const { secretAccessKey, enabled, ...config } = s3Input.parse(raw);
  try {
    await assertSafeEndpoint(config.endpoint);
  } catch (error) {
    throw new Refused((error as Error).message);
  }
  const existing = await db.backupDestination.findUnique({ where: { kind: "s3" } });
  // Changing where files go needs the secret again, or a stolen session could send it elsewhere.
  const moved = existing && (existing.config as unknown as S3Settings).endpoint !== config.endpoint;
  if (!secretAccessKey && (!existing || moved)) throw new Refused("Enter the secret access key.");
  const secret = secretAccessKey ? seal({ secretAccessKey }) : existing!.secret;
  await db.$transaction(async (tx) => {
    await tx.backupDestination.upsert({ where: { kind: "s3" }, create: { kind: "s3", config, secret, enabled }, update: { config, secret, enabled } });
    await record(tx, saved(actor, "s3", { ...config, enabled, secretReplaced: Boolean(secretAccessKey) }, existing));
  });
}

/** Saves the Google client. A different client, or a new secret, means connecting again. */
export async function saveDrive(db: PrismaClient, actor: AccessScope, raw: z.input<typeof driveInput>) {
  requirePermission(actor, "backup.manage");
  const { clientId, clientSecret, enabled } = driveInput.parse(raw);
  const existing = await db.backupDestination.findUnique({ where: { kind: "gdrive" } });
  const same = existing && (existing.config as { clientId: string }).clientId === clientId && !clientSecret;
  if (!same && !clientSecret) throw new Refused("Enter the client secret.");
  const config = { clientId, connected: Boolean(same && (existing.config as { connected: boolean }).connected) };
  const secret = same ? existing.secret : seal({ clientSecret });
  await db.$transaction(async (tx) => {
    await tx.backupDestination.upsert({ where: { kind: "gdrive" }, create: { kind: "gdrive", config, secret, enabled }, update: { config, secret, enabled } });
    await record(tx, saved(actor, "gdrive", { ...config, enabled }, existing));
  });
}

export async function driveClient(db: PrismaClient, actor: AccessScope) {
  requirePermission(actor, "backup.manage");
  const row = await db.backupDestination.findUnique({ where: { kind: "gdrive" } });
  if (!row) throw new Refused("Save the Google client id and secret first.");
  const { clientId } = row.config as { clientId: string };
  return { clientId, clientSecret: open<DriveSecrets>(row.secret).clientSecret };
}

export async function connectDrive(db: PrismaClient, actor: AccessScope, refreshToken: string) {
  const { clientId, clientSecret } = await driveClient(db, actor);
  await db.$transaction(async (tx) => {
    const existing = await tx.backupDestination.findUniqueOrThrow({ where: { kind: "gdrive" } });
    await tx.backupDestination.update({ where: { kind: "gdrive" }, data: { config: { clientId, connected: true }, secret: seal({ clientSecret, refreshToken }) } });
    await record(tx, saved(actor, "gdrive", { clientId, connected: true, enabled: existing.enabled }, existing));
  });
}

/** Usable destinations, with their adapters. */
export async function openDestinations(db: PrismaClient): Promise<{ kind: Kind; storage: Storage }[]> {
  const rows = await db.backupDestination.findMany({ where: { enabled: true }, orderBy: { kind: "asc" } });
  return rows.flatMap((row): { kind: Kind; storage: Storage }[] => {
    if (row.kind === "s3") {
      const secrets = () => open<{ secretAccessKey: string }>(row.secret).secretAccessKey;
      return [{ kind: "s3" as const, storage: s3Storage(row.config as unknown as S3Settings, secrets()) }];
    }
    const { clientId, connected } = row.config as { clientId: string; connected: boolean };
    if (!connected) return [];
    const { clientSecret, refreshToken } = open<DriveSecrets>(row.secret);
    return [{ kind: "gdrive" as const, storage: driveStorage({ clientId, clientSecret, refreshToken: refreshToken! }) }];
  });
}
