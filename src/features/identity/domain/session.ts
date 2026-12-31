const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Without "Keep me signed in": fixed, however much the app is used. */
export const SHORT_MS = 12 * HOUR;
/** With it: this long without use, and never longer than the limit in all. */
export const IDLE_MS = 7 * DAY;
export const LIMIT_MS = 90 * DAY;

export interface SessionTimes {
  createdAt: Date;
  expiresAt: Date;
}

/** A remembered session always outlasts a day; a short one never does. */
export const isRemembered = (session: SessionTimes) => session.expiresAt.getTime() - session.createdAt.getTime() > DAY;

export const rememberedUntil = (createdAt: Date, now = new Date()) => new Date(Math.min(now.getTime() + IDLE_MS, createdAt.getTime() + LIMIT_MS));

/** The later expiry that use has earned, or null when there is nothing worth writing. Moves at most once an hour. */
export function extendedExpiry(session: SessionTimes, now = new Date()): Date | null {
  if (!isRemembered(session) || session.expiresAt <= now) return null;
  const until = rememberedUntil(session.createdAt, now);
  return until.getTime() - session.expiresAt.getTime() >= HOUR ? until : null;
}
