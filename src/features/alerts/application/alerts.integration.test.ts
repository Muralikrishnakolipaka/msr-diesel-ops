import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@/infrastructure/connect";
import { emptyTestDatabase } from "@/infrastructure/test-db";
import { validateInvoice } from "@/infrastructure/payment-invoice";
import { loadActor } from "@/features/identity/application/actor";
import { setUserActive, signOutOwnDevices } from "@/features/identity/application/users";
import type { AccessScope } from "@/features/identity/domain/access";
import { SEEDED_ROLES } from "@/features/identity/domain/permissions";
import { attachInvoice, decidePayment, getPayment, readNotifications, saveDrafts, submitPayments } from "@/features/payments/application/payments";
import type { Alert, Delivery } from "../domain/alert";
import { deliverDue } from "./deliver";
import { turnOffAlerts, turnOnAlerts } from "./devices";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("payment alerts to phones", () => {
  const db = url ? connect(url) : (null as never);
  const owner = url ? connect(process.env.TEST_MIGRATE_DATABASE_URL!) : (null as never);
  let site: number, user: AccessScope, director: AccessScope, admin: AccessScope;
  let sent: { endpoint: string; alert: Alert }[];
  let answer: (endpoint: string) => Delivery;
  const send = async (device: { endpoint: string }, alert: Alert) => {
    sent.push({ endpoint: device.endpoint, alert });
    return answer(device.endpoint);
  };
  const later = (minutes: number) => new Date(Date.now() + minutes * 60_000);

  const device = (name: string) => ({
    endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
    keys: { p256dh: randomBytes(65).toString("base64url"), auth: randomBytes(16).toString("base64url") },
  });
  const signIn = async (actor: AccessScope, expiresAt = later(60)) => {
    const id = randomUUID();
    await db.session.create({ data: { id, userId: actor.userId, token: randomUUID(), expiresAt } });
    return id;
  };
  const phone = async (actor: AccessScope, name: string, expiresAt?: Date) => {
    const session = await signIn(actor, expiresAt);
    await turnOnAlerts(db, actor, session, device(name));
    return session;
  };
  const submit = async (count = 1) => {
    const rows = Array.from({ length: count }, () => ({ id: randomUUID(), version: null, siteId: site, subcontract: "MSR" as const, supplier: "Secret supplier", amount: "4321.00", purpose: "Parts", reference: "" }));
    const invoice = await validateInvoice("a.pdf", new TextEncoder().encode("%PDF-1.7\n%%EOF"));
    const attached = [];
    for (const row of await saveDrafts(db, user, { batchId: randomUUID(), date: "2026-12-29", rows })) attached.push(await attachInvoice(db, user, row, invoice));
    await submitPayments(db, user, { rows: attached, response: "" });
    return Promise.all(attached.map(async ({ id }) => (await getPayment(db, user, id)).payment));
  };

  beforeEach(async () => {
    await emptyTestDatabase(owner);
    sent = [];
    answer = () => "sent";
    site = (await db.site.create({ data: { name: "Site A", code: "A1" } })).id;
    const make = async (role: string, mobile: string) => {
      const { id: roleId } = await db.role.create({ data: { name: role, isSystem: true, permissions: { create: SEEDED_ROLES[role].map((permission) => ({ permission })) } } });
      await db.user.create({ data: { id: role, name: role, email: `${mobile}@mobile.invalid`, phoneNumber: mobile, roleId, allSites: true } });
      return (await loadActor(db, role))!.scope;
    };
    user = await make("Payment user", "+919000000001");
    director = await make("Director", "+919000000002");
    admin = await make("Administrator", "+919000000003");
  });
  afterAll(async () => {
    await db.$disconnect();
    await owner.$disconnect();
  });

  it("sends the Director one alert for payments submitted together, once, without names or amounts", async () => {
    await phone(director, "phone");
    await submit(3);
    await deliverDue(db, send, later(1));
    expect(sent.map(({ alert }) => alert.body)).toEqual(["3 payments are waiting for your approval."]);
    expect(JSON.stringify(sent)).not.toMatch(/Secret|4321|Site A/);
    await deliverDue(db, send, later(2));
    expect(sent).toHaveLength(1);
  });

  it("tells the person who submitted it about the decision, and opens that payment", async () => {
    await phone(user, "office");
    const [payment] = await submit();
    await decidePayment(db, director, { id: payment.id, version: payment.version, decision: "approved", remark: "" });
    await deliverDue(db, send, later(1));
    expect(sent.map(({ alert }) => [alert.tag, alert.url])).toEqual([["decision", `/payments/${payment.id}`]]);
  });

  it("says nothing about what was read or decided before the alert went", async () => {
    await phone(director, "phone");
    const [payment] = await submit();
    await decidePayment(db, director, { id: payment.id, version: payment.version, decision: "approved", remark: "" });
    await deliverDue(db, send, later(1));
    await submit();
    await readNotifications(db, director);
    await deliverDue(db, send, later(1));
    expect(sent).toEqual([]);
  });

  it("stops with the sign-in, however that ends", async () => {
    await phone(director, "signed-out");
    await signOutOwnDevices(db, director);
    await submit();
    await deliverDue(db, send, later(1));
    await phone(director, "expired", later(30));
    await submit();
    await deliverDue(db, send, later(31));
    await phone(director, "left");
    await submit();
    await setUserActive(db, admin, director.userId, false);
    await deliverDue(db, send, later(1));
    expect(sent).toEqual([]);
    expect(await db.pushDevice.count()).toBe(0);
  });

  it("forgets a device the push service says is gone, and still reaches the others", async () => {
    await phone(director, "old");
    await phone(director, "new");
    answer = (endpoint) => (endpoint.endsWith("old") ? "gone" : "sent");
    await submit();
    await deliverDue(db, send, later(1));
    expect((await db.pushDevice.findMany()).map((each) => each.endpoint)).toEqual([device("new").endpoint]);
  });

  it("tries again a minute later when the push service is busy, and gives up after an hour", async () => {
    await phone(director, "phone", later(600));
    answer = () => "later";
    await submit();
    await deliverDue(db, send, later(1));
    await deliverDue(db, send, later(1.5));
    expect(sent).toHaveLength(1);
    await deliverDue(db, send, later(3));
    expect(sent).toHaveLength(2);
    await deliverDue(db, send, later(70));
    expect(sent).toHaveLength(3);
    await deliverDue(db, send, later(200));
    expect(sent).toHaveLength(3);
  });

  it("moves a shared browser's alerts to whoever signed in last, and turns off", async () => {
    await phone(director, "shared");
    const session = await phone(user, "shared");
    expect((await db.pushDevice.findMany()).map((each) => each.sessionId)).toEqual([session]);
    await turnOffAlerts(db, director, session);
    expect(await db.pushDevice.count()).toBe(1);
    await turnOffAlerts(db, user, session);
    expect(await db.pushDevice.count()).toBe(0);
  });

  it("refuses an address that is not a push service, and another person's sign-in", async () => {
    const session = await signIn(director);
    await expect(turnOnAlerts(db, director, session, { ...device("x"), endpoint: "https://mysql:3306/" })).rejects.toThrow("not supported");
    await expect(turnOnAlerts(db, user, session, device("x"))).rejects.toThrow();
    expect(await db.pushDevice.count()).toBe(0);
  });
});
