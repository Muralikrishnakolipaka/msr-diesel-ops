// mariadb-dump | gzip | age. The plain dump is never written to disk.
import { spawn } from "node:child_process";
import { PassThrough } from "node:stream";
import { createGzip } from "node:zlib";
import { pipeline } from "node:stream/promises";

/** Signing people back in after a restore is safer than reviving old sessions and codes. Devices need their session. */
const WITHOUT_ROWS = ["session", "push_device", "verification"];

function finished(child: ReturnType<typeof spawn>, name: string) {
  let complaint = "";
  child.stderr?.on("data", (chunk) => (complaint = (complaint + chunk).slice(-500)));
  return new Promise<void>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`${name} failed: ${complaint.trim()}`))));
  });
}

export async function encryptedDump(databaseUrl: string, publicKey: string): Promise<Uint8Array<ArrayBuffer>> {
  const url = new URL(databaseUrl);
  const database = url.pathname.slice(1);
  const dump = spawn("mariadb-dump", [
    "--host", url.hostname, "--port", url.port || "3306", "--user", decodeURIComponent(url.username),
    "--single-transaction", "--skip-lock-tables", "--no-tablespaces", "--hex-blob", "--default-character-set=utf8mb4",
    ...WITHOUT_ROWS.map((table) => `--ignore-table-data=${database}.${table}`),
    database,
    // The password goes in the environment so it never shows in the process list.
  ], { env: { ...process.env, MYSQL_PWD: decodeURIComponent(url.password) } });
  const age = spawn("age", ["--encrypt", "--recipient", publicKey]);

  const chunks: Buffer[] = [];
  age.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
  const through = new PassThrough();
  await Promise.all([
    finished(dump, "mariadb-dump"),
    finished(age, "age"),
    pipeline(dump.stdout, through, createGzip(), age.stdin),
  ]);
  return new Uint8Array(Buffer.concat(chunks));
}
