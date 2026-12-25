// The whole path against a real MySQL and stand-in storage: dump, encrypt, upload, read back, retain, restore.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type AccessScope, Refused } from "@/features/identity/domain/access";
import { ALL_PERMISSIONS, SEEDED_ROLES } from "@/features/identity/domain/permissions";
import { connect } from "@/infrastructure/connect";
import { encryptedDump } from "@/infrastructure/dump";
import { driveStorage } from "@/infrastructure/storage/drive";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { connectDrive, listDestinations, openDestinations, saveDrive, saveS3 } from "./destinations";
import { backupWarning, listRuns, performNext, queueIfDue, requestRun, savePlan } from "./runs";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("backups", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  const admin: AccessScope = { userId: "u", userName: "Admin", permissions: new Set(ALL_PERMISSIONS), sites: "all" };
  const files = new Map<string, Buffer>();
  let server: Server;
  let endpoint = "";
  let folder = "";
  let publicKey = "";
  let keyFile = "";
  let damage = false;

  beforeAll(async () => {
    process.env.BACKUP_SECRET_KEY = randomBytes(32).toString("base64");
    // A stand-in for S3: keeps what is PUT, and can be told to hand back damaged bytes.
    server = createServer((request, response) => {
      const name = request.url!;
      const chunks: Buffer[] = [];
      request.on("data", (c) => chunks.push(c));
      request.on("end", () => {
        if (request.method === "PUT") files.set(name, Buffer.concat(chunks));
        if (request.method === "DELETE") files.delete(name);
        const found = request.method === "GET" ? files.get(name) : Buffer.alloc(0);
        response.writeHead(found ? 200 : 404).end(damage && request.method === "GET" ? Buffer.from("damaged") : found);
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    endpoint = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    folder = mkdtempSync(join(tmpdir(), "msr-backup-"));
    keyFile = join(folder, "key.txt");
    execFileSync("age-keygen", ["-o", keyFile], { stdio: "ignore" });
    publicKey = execFileSync("age-keygen", ["-y", keyFile]).toString().trim();
  });

  const s3 = () => ({ endpoint, region: "local", bucket: "b", prefix: "msr/", accessKeyId: "test", secretAccessKey: "not-a-real-secret", enabled: true });
  const tools = () => ({ destinations: () => openDestinations(db), dump: () => encryptedDump(url!, publicKey) });

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    files.clear();
    damage = false;
  });

  afterAll(async () => {
    server.close();
    rmSync(folder, { recursive: true, force: true });
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("uploads an encrypted file, checks it, and restores the data from it", async () => {
    await saveS3(db, admin, s3());
    const tableNames = async () => (await owner.$queryRaw<Record<string, string>[]>`SHOW TABLES`).map((row) => Object.values(row)[0]).sort();
    const before = await tableNames();
    await db.site.create({ data: { name: "Nandi — నంది", code: "N1" } });
    await requestRun(db, admin);
    expect(await performNext(db, tools())).toMatchObject({ status: "succeeded" });

    const [stored] = [...files.values()];
    expect(stored.subarray(0, 21).toString()).toBe("age-encryption.org/v1");
    expect(await backupWarning(db)).toBeNull();
    const [run] = await listRuns(db, admin);
    expect(run.sha256).toBe(createHash("sha256").update(stored).digest("hex"));

    const file = join(folder, "backup.sql.gz.age");
    writeFileSync(file, stored);
    await emptyTestDatabase(owner);
    await owner.$executeRawUnsafe("CREATE TABLE added_later (id INT)");
    execFileSync("sh", ["scripts/restore.sh", file, keyFile], { env: { ...process.env, MIGRATE_DATABASE_URL: process.env.TEST_MIGRATE_DATABASE_URL } });
    expect((await db.site.findMany()).map((s) => s.name)).toEqual(["Nandi — నంది"]);
    expect(await db.backupDestination.count()).toBe(1);
    // A table the backup does not know is gone, so later migrations can be applied again.
    // Every table comes back, migration history included, and nothing else is left.
    expect(await tableNames()).toEqual(before);
  }, 90_000);

  it("fails, and warns, when the stored file does not match", async () => {
    await saveS3(db, admin, s3());
    damage = true;
    await requestRun(db, admin);
    const result = await performNext(db, tools());
    expect(result).toMatchObject({ status: "failed" });
    expect(result!.error).toContain("does not match");
    expect(await backupWarning(db)).toContain("failed");
  }, 60_000);

  it("removes files that retention no longer keeps", async () => {
    await saveS3(db, admin, s3());
    await savePlan(db, admin, { time: "02:00", keepDaily: 1, keepMonthly: 0 });
    const fake = { ...tools(), dump: async () => new Uint8Array([1, 2, 3]) };
    for (const day of ["2026-01-01", "2026-01-05"]) {
      await requestRun(db, admin);
      await performNext(db, fake, () => new Date(`${day}T06:00:00Z`));
    }
    expect(files.size).toBe(1);
    expect((await db.backupUpload.findMany({ orderBy: { id: "asc" } })).map((u) => u.removedAt !== null)).toEqual([true, false]);
  });

  it("queues one scheduled run a day, only once there is somewhere to send it", async () => {
    const now = new Date("2026-01-02T00:00:00Z");
    await queueIfDue(db, now);
    expect(await db.backupRun.count()).toBe(0);
    await saveS3(db, admin, s3());
    await queueIfDue(db, now);
    await queueIfDue(db, new Date("2026-01-02T03:00:00Z"));
    expect(await db.backupRun.count()).toBe(1);
  });

  it("keeps secrets unreadable and needs the right permission", async () => {
    await saveS3(db, admin, s3());
    const row = await db.backupDestination.findFirstOrThrow();
    expect(JSON.stringify(row)).not.toContain("not-a-real-secret");
    expect(JSON.stringify(await listDestinations(db, admin))).not.toContain("not-a-real-secret");
    expect(JSON.stringify(await db.auditLog.findMany({ select: { after: true } }))).not.toContain("not-a-real-secret");
    await expect(saveS3(db, admin, { ...s3(), endpoint: "http://127.0.0.2:1", secretAccessKey: "" })).rejects.toThrow("secret");
    const manager: AccessScope = { ...admin, permissions: new Set(SEEDED_ROLES["Site manager"]) };
    await expect(listDestinations(db, manager)).rejects.toThrow(Refused);
    await expect(requestRun(db, manager)).rejects.toThrow(Refused);
    await expect(listRuns(db, manager)).rejects.toThrow(Refused);
  });

  it("refuses an address inside the server unless a test says otherwise", async () => {
    const allowed = process.env.BACKUP_ALLOW_LOCAL_STORAGE;
    delete process.env.BACKUP_ALLOW_LOCAL_STORAGE;
    try {
      await expect(saveS3(db, admin, { ...s3(), endpoint: "https://127.0.0.1" })).rejects.toThrow("public");
      await expect(saveS3(db, admin, { ...s3(), endpoint: "http://example.com" })).rejects.toThrow("https");
    } finally {
      process.env.BACKUP_ALLOW_LOCAL_STORAGE = allowed;
    }
  });

  it("sends a compressed, encrypted backup to Google Drive", async () => {
    const kept = new Map<string, Uint8Array<ArrayBuffer>>();
    vi.stubGlobal("fetch", async (input: string, init: RequestInit = {}) => {
      const at = new URL(input);
      if (at.host === "oauth2.googleapis.com") return Response.json({ access_token: "t" });
      if (at.pathname.startsWith("/upload")) return new Response(null, { headers: { location: "https://upload.example/1" } });
      if (at.host === "upload.example") {
        kept.set("1", init.body as Uint8Array<ArrayBuffer>);
        return Response.json({ id: "1" });
      }
      return at.searchParams.get("alt") === "media" ? new Response(kept.get("1")) : Response.json({ files: [{ id: "1" }] });
    });
    try {
      await saveDrive(db, admin, { clientId: "test.apps.example", clientSecret: "not-a-real-secret", enabled: true });
      await connectDrive(db, admin, "not-a-real-token");
      await db.site.create({ data: { name: "Nandi", code: "N1" } });
      await requestRun(db, admin);
      expect(await performNext(db, tools())).toMatchObject({ status: "succeeded" });

      const file = join(folder, "drive.sql.gz.age");
      writeFileSync(file, kept.get("1")!);
      const sql = gunzipSync(execFileSync("age", ["--decrypt", "--identity", keyFile, file])).toString();
      expect(sql).toContain("Nandi");
      expect(sql).toContain("Dump completed");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("shows what Google said when it refuses", async () => {
    const fake = (async (input: string) =>
      new URL(input).host === "oauth2.googleapis.com"
        ? Response.json({ access_token: "t" })
        : Response.json({ error: { message: "Google Drive API is not enabled." } }, { status: 403 })) as typeof fetch;
    const storage = driveStorage({ clientId: "c", clientSecret: "s", refreshToken: "r" }, fake);
    await expect(storage.put("a.age", new Uint8Array([1]))).rejects.toThrow("403. Google Drive API is not enabled.");
  });

  it("speaks to Google Drive: upload, read back, remove", async () => {
    const drive = new Map<string, { name: string; data?: Uint8Array }>();
    const fake = (async (input: string, init: RequestInit = {}) => {
      const at = new URL(input);
      if (at.host === "oauth2.googleapis.com") return Response.json({ access_token: "t" });
      if (at.pathname.startsWith("/upload")) {
        drive.set("1", { name: JSON.parse(String(init.body)).name });
        return new Response(null, { headers: { location: "https://upload.example/1" } });
      }
      if (at.host === "upload.example") {
        drive.get("1")!.data = init.body as Uint8Array;
        return Response.json({ id: "1" });
      }
      if (init.method === "DELETE") {
        drive.delete("1");
        return new Response(null, { status: 204 });
      }
      if (at.searchParams.get("alt") === "media") return new Response(drive.get("1")!.data as Uint8Array<ArrayBuffer>);
      return Response.json({ files: [...drive].map(([id]) => ({ id })) });
    }) as typeof fetch;
    const storage = driveStorage({ clientId: "c", clientSecret: "s", refreshToken: "r" }, fake);
    await storage.put("a.age", new Uint8Array([7, 8]));
    expect(await storage.get("a.age")).toEqual(new Uint8Array([7, 8]));
    await storage.remove("a.age");
    expect(drive.size).toBe(0);
  });
});
