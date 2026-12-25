// What the sign-in library must do for us, checked against it rather than assumed.
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { beforeAll, describe, expect, it } from "vitest";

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
    await db().user.create({ data: { id: userId, name: "T", email: `${userId}@mobile.invalid`, phoneNumber: mobile, roleId: role.id } });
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
});
