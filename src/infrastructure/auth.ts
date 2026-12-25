import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { phoneNumber, twoFactor } from "better-auth/plugins";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/features/identity/domain/credentials";
import { db } from "./db";
import { requireEnv } from "./env";

const SESSION_SECONDS = 12 * 60 * 60;

// No /api/auth route is mounted: these functions are reachable only through our server actions.
function createAuth() {
  return betterAuth({
    secret: requireEnv("BETTER_AUTH_SECRET", 32),
    baseURL: requireEnv("BETTER_AUTH_URL"),
    database: prismaAdapter(db(), { provider: "mysql" }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: PASSWORD_MIN_LENGTH, maxPasswordLength: PASSWORD_MAX_LENGTH },
    session: { expiresIn: SESSION_SECONDS, disableSessionRefresh: true },
    databaseHooks: {
      session: {
        create: {
          // A deactivated person cannot start a session by any route.
          before: async (session) => {
            const user = await db().user.findUnique({ where: { id: session.userId }, select: { active: true } });
            return user?.active ? undefined : false;
          },
        },
      },
    },
    plugins: [phoneNumber(), twoFactor({ issuer: "MSR Diesel Ops" }), nextCookies()],
  });
}

const globalForAuth = globalThis as unknown as { auth?: ReturnType<typeof createAuth> };
export const auth = () => (globalForAuth.auth ??= createAuth());
