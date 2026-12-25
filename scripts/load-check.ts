// Fills an EMPTY throwaway system with a year of made-up data, then loads it with 50 signed-in users.
// docs/runbooks/load-check.md. Never run it where real data lives.
import "dotenv/config";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { addDays, today } from "../src/features/operations/domain/report";
import { connect } from "../src/infrastructure/connect";
import { requireEnv } from "../src/infrastructure/env";

const SITES = 30;
const DAYS = 365;
const LINES = 5;
const USERS = Number(process.env.LOAD_USERS ?? 50);
const ROUNDS = 10;
const TARGET = process.env.LOAD_TARGET ?? "http://web:3000";

const secret = requireEnv("BETTER_AUTH_SECRET", 32);
const db = connect(requireEnv("MIGRATE_DATABASE_URL"));
if (process.env.LOAD_CHECK !== "yes" || (await db.dailyReport.count()) > 0) {
  throw new Error("Refusing: set LOAD_CHECK=yes, on a system with no reports.");
}

const types = await db.listItem.findMany({ where: { listKey: "vehicle_type" } });
const sites: number[] = [];
for (let s = 0; s < SITES; s++) {
  const site = await db.site.create({ data: { name: `Load ${String(s + 1).padStart(2, "0")}`, code: `L${s + 1}` } });
  sites.push(site.id);
  const used = LINES * 40;
  await db.dailyReport.createMany({
    data: Array.from({ length: DAYS }, (_, d) => ({
      siteId: site.id, reportDate: new Date(`${addDays(today(), d - DAYS + 1)}T00:00:00Z`), status: "submitted" as const,
      opening: 100_000 - d * used, received: 0, used, adjustment: 0, closing: 100_000 - (d + 1) * used, createdBy: "load", remarks: "",
    })),
  });
  const reports = await db.dailyReport.findMany({ where: { siteId: site.id }, orderBy: { reportDate: "asc" }, select: { id: true } });
  await db.issueLine.createMany({
    data: reports.flatMap((r, d) => Array.from({ length: LINES }, (_, v) => ({
      reportId: r.id, position: v, vehicleTypeId: types[v % types.length].id, registration: `LOAD-${s}-${v}`, meterKey: `LOAD${s}${v}`,
      litres: 40, remarks: "", startMeter: d * 8, closeMeter: d * 8 + 8, meterUnit: "hours" as const, trips: 4, tonnage: 20,
    }))),
  });
}

const roles = await db.role.findMany();
const roleId = (name: string) => roles.find((r) => r.name === name)!.id;
const people = [];
for (let u = 0; u < USERS; u++) {
  const id = randomUUID();
  const office = u < 5;
  const site = sites[u % SITES];
  await db.user.create({
    data: {
      id, name: `Load user ${u}`, phoneNumber: `+91800000${String(u).padStart(4, "0")}`, email: `load${u}@example.invalid`,
      roleId: roleId(office ? "Administrator" : "Site manager"), allSites: office, mustChangePassword: false, twoFactorEnabled: true,
      sites: office ? undefined : { create: { siteId: site } },
    },
  });
  const token = randomBytes(24).toString("base64url");
  await db.session.create({ data: { id: randomUUID(), userId: id, token, expiresAt: new Date(Date.now() + 3_600_000) } });
  const signature = createHmac("sha256", secret).update(token).digest("base64");
  people.push({ office, site, cookie: `__Secure-better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}` });
}
await db.$disconnect();

const times = new Map<string, number[]>();
let failures = 0;

async function visit(name: string, path: string, cookie: string) {
  const started = performance.now();
  const response = await fetch(TARGET + path, { headers: { cookie }, redirect: "manual" });
  await response.arrayBuffer();
  if (response.status !== 200) failures++;
  times.set(name, [...(times.get(name) ?? []), performance.now() - started]);
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const thinkMs = Number(process.env.THINK_MS ?? 3000);

await Promise.all(people.map(async (person, u) => {
  for (let round = 0; round < ROUNDS; round++) {
    const site = person.office ? sites[(u + round) % SITES] : person.site;
    const pages: [string, string][] = [
      ["entry", `/reports/${site}/${addDays(today(), -(round % 3))}`],
      ["ledger", `/ledger?site=${site}`],
      ...(person.office ? [["check", "/check"], ["analytics", "/analytics"], ["stock", "/analytics/stock"], ["usage", "/analytics/usage"]] as [string, string][] : []),
    ];
    for (const [name, path] of pages) {
      await pause(Math.random() * thinkMs);
      await visit(name, path, person.cookie);
    }
  }
}));

for (const [name, values] of times) {
  values.sort((a, b) => a - b);
  const at = (share: number) => Math.round(values[Math.min(values.length - 1, Math.floor(values.length * share))]);
  console.log(`${name.padEnd(10)} requests ${String(values.length).padStart(4)}  median ${at(0.5)} ms  p95 ${at(0.95)} ms  worst ${at(1)} ms`);
}
console.log(`failed requests: ${failures}`);
