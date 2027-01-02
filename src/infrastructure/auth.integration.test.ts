// What the sign-in library must do for us, checked against it rather than assumed.
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("sign-in", () => {
  const mobile = "+919000000077";
  const password = randomUUID();
  let userId: string;

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: url, BETTER_AUTH_SECRET: randomUUID(), BETTER_AUTH_URL: "http://localhost:3000" });
    const { db } = await import("./db");
    const role = await db().role.upsert({ where: { name: "Sign-in test" }, create: { name: "Sign-in test" }, update: {} });
    await db().user.deleteMany({ where: { phoneNumber: mobile } }).catch(() => undefined);
    userId = randomUUID();
    await db().user.create({ data: { id: userId, name: "T", email: `${userId}@mobile.invalid`, phoneNumber: mobile, roleId: role.id, allSites: true } });
    await db().account.create({ data: { id: randomUUID(), userId, accountId: userId, providerId: "credential", password: await hashPassword(password) } });
  });

  const signIn = async () => {
    const { auth } = await import("./auth");
    return auth().api.signInPhoneNumber({ body: { phoneNumber: mobile, password }, headers: new Headers() });
  };
  const sessions = async () => (await import("./db")).db().session.count({ where: { userId } });

  it("gives no session until the second step when two-step is set up", async () => {
    const { db } = await import("./db");
    await db().user.update({ where: { id: userId }, data: { twoFactorEnabled: true } });
    expect(await signIn()).toMatchObject({ twoFactorRedirect: true });
    expect(await sessions()).toBe(0);
  });

  it("gives a deactivated person no session", async () => {
    const { db } = await import("./db");
    await db().user.update({ where: { id: userId }, data: { twoFactorEnabled: false, active: false } });
    await expect(signIn()).rejects.toThrow();
    expect(await sessions()).toBe(0);
  });

  it("does not issue a session to an account without any assigned site", async () => {
    const { db } = await import("./db");
    await db().user.update({ where: { id: userId }, data: { twoFactorEnabled: false, active: true, allSites: false } });
    try {
      await expect(signIn()).rejects.toThrow();
      expect(await sessions()).toBe(0);
    } finally {
      await db().user.update({ where: { id: userId }, data: { allSites: true } });
    }
  });

  describe("how long it lasts", () => {
    const DAY = 24 * 60 * 60 * 1000;
    const only = async () => (await import("./db")).db().session.findFirstOrThrow({ where: { userId } });
    const daysLeft = async () => ((await only()).expiresAt.getTime() - Date.now()) / DAY;

    /** Signs in as a browser would and gives back the cookies it would keep. */
    async function browser(rememberMe: boolean) {
      const { auth } = await import("./auth");
      const { headers } = await auth().api.signInPhoneNumber({ body: { phoneNumber: mobile, password, rememberMe }, headers: new Headers(), returnHeaders: true });
      const set = headers.getSetCookie();
      return { set, headers: new Headers({ cookie: set.map((cookie) => cookie.split(";")[0]).join("; ") }) };
    }

    beforeEach(async () => {
      const { db } = await import("./db");
      await db().user.update({ where: { id: userId }, data: { twoFactorEnabled: false, active: true } });
      await db().session.deleteMany({ where: { userId } });
    });

    it("is 12 hours, in a cookie that goes with the browser, unless asked to remember", async () => {
      const { set } = await browser(false);
      expect(await daysLeft()).toBeCloseTo(0.5, 2);
      expect(set.find((cookie) => cookie.includes("session_token"))).not.toMatch(/max-age/i);
    });

    it("is 7 days when remembered, in a cookie scripts cannot read", async () => {
      const { set } = await browser(true);
      expect(await daysLeft()).toBeCloseTo(7, 2);
      const cookie = set.find((each) => each.includes("session_token"));
      expect(cookie).toMatch(/max-age=7776000/i);
      expect(cookie).toMatch(/httponly/i);
      expect(cookie).toMatch(/samesite=lax/i);
    });

    it("moves on with use, but not past 90 days", async () => {
      const { db } = await import("./db");
      const { keepSignedIn } = await import("@/features/identity/application/sessions");
      await browser(true);
      const { id } = await only();
      await db().session.update({ where: { id }, data: { createdAt: new Date(Date.now() - 10 * DAY), expiresAt: new Date(Date.now() + DAY) } });
      await keepSignedIn(db(), await only());
      expect(await daysLeft()).toBeCloseTo(7, 2);
      await db().session.update({ where: { id }, data: { createdAt: new Date(Date.now() - 88 * DAY), expiresAt: new Date(Date.now() + DAY) } });
      await keepSignedIn(db(), await only());
      expect(await daysLeft()).toBeCloseTo(2, 2);
    });

    it("is over once the time in the database has passed, whatever the cookie says", async () => {
      const { db } = await import("./db");
      const { auth } = await import("./auth");
      const { headers } = await browser(true);
      expect(await auth().api.getSession({ headers })).not.toBeNull();
      await db().session.updateMany({ where: { userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
      expect(await auth().api.getSession({ headers })).toBeNull();
    });

    it("is not lengthened by changing the password", async () => {
      const { auth } = await import("./auth");
      const { headers } = await browser(false);
      const before = await only();
      await auth().api.changePassword({ body: { currentPassword: password, newPassword: password, revokeOtherSessions: true }, headers });
      const now = await only();
      expect(now.id).not.toBe(before.id);
      expect(now.expiresAt).toEqual(before.expiresAt);
    });
  });
});
