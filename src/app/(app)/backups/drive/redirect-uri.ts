import { requireEnv } from "@/infrastructure/env";

export const STATE_COOKIE = "drive_state";
export const redirectUri = () => `${requireEnv("BETTER_AUTH_URL").replace(/\/+$/, "")}/backups/drive/callback`;
export const back = (result: string) => new URL(`/backups?drive=${result}`, requireEnv("BETTER_AUTH_URL"));
