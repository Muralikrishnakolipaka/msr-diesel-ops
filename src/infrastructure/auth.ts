import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { phoneNumber, twoFactor } from "better-auth/plugins";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/features/identity/domain/credentials";
import { isRemembered, LIMIT_MS, rememberedUntil, SHORT_MS } from "@/features/identity/domain/session";
import { hasSiteAssignment } from "@/features/identity/domain/site-assignment";
import { INSTALLED_APP_NAME } from "@/features/settings/domain/branding";
import { db } from "./db";
import { requireEnv } from "./env";

// Better Auth gives a session that is not to be remembered one day, and any other the full limit.
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// No /api/auth route is mounted: these functions are reachable only through our server actions.
function createAuth() {
  return betterAuth({
    secret: requireEnv("BETTER_AUTH_SECRET", 32),
    baseURL: requireEnv("BETTER_AUTH_URL"),
    database: prismaAdapter(db(), { provider: "mysql" }),
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: PASSWORD_MIN_LENGTH, maxPasswordLength: PASSWORD_MAX_LENGTH },
    // This is the life of a remembered cookie. The expiry in the database decides: set below, moved on by keepSignedIn.
    session: { expiresIn: LIMIT_MS / 1000, disableSessionRefresh: true },
    databaseHooks: {
      session: {
        create: {
          // A deactivated person cannot start a session by any route.
          before: async (session, ctx) => {
            const user = await db().user.findUnique({ where: { id: session.userId }, select: { active: true, deletedAt: true, allSites: true, sites: { select: { siteId: true } } } });
            if (!user?.active || user.deletedAt || !hasSiteAssignment(user.allSites, user.sites)) return false;
            // Changing a password or setting up two-step replaces the session; that must not lengthen a short one.
            const replaced = ctx?.context.session?.session;
            if (replaced && !isRemembered(replaced)) return { data: { expiresAt: replaced.expiresAt } };
            const now = new Date();
            const remember = session.expiresAt.getTime() - now.getTime() > ONE_DAY_MS;
            return { data: { expiresAt: remember ? rememberedUntil(session.createdAt, now) : new Date(now.getTime() + SHORT_MS) } };
          },
        },
      },
    },
    plugins: [phoneNumber(), twoFactor({ issuer: INSTALLED_APP_NAME }), nextCookies()],
  });
}

const globalForAuth = globalThis as unknown as { auth?: ReturnType<typeof createAuth> };
export const auth = () => (globalForAuth.auth ??= createAuth());
