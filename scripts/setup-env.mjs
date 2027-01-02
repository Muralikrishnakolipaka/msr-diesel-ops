// Writes .env for Docker with fresh random secrets. Never overwrites.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const secret = (bytes = 18) => randomBytes(bytes).toString("base64url");

// `node scripts/setup-env.mjs production` writes .env.production instead.
const production = process.argv[2] === "production";
const file = production ? ".env.production" : ".env";

writeFileSync(
  file,
  [
    `MYSQL_ROOT_PASSWORD=${secret()}`,
    `MYSQL_MIGRATE_PASSWORD=${secret()}`,
    `MYSQL_APP_PASSWORD=${secret()}`,
    `BETTER_AUTH_SECRET=${secret(36)}`,
    "# Protects stored storage credentials. 32 bytes, base64.",
    `BACKUP_SECRET_KEY=${randomBytes(32).toString("base64")}`,
    "# Backups are encrypted to this key (age1...). Make it on another machine: docs/runbooks/backups.md",
    "BACKUP_PUBLIC_KEY=",
    "# Signs payment alerts to phones. Changing it turns them off until each person opens the app again.",
    `PUSH_PRIVATE_KEY=${secret(32)}`,
    ...(production ? ["# The name people type, for example diesel.example.com", `DOMAIN=${process.env.DOMAIN ?? ""}`, "# Where Let's Encrypt sends certificate warnings.", `LETSENCRYPT_EMAIL=${process.env.LETSENCRYPT_EMAIL ?? ""}`] : []),
    "",
  ].join("\n"),
  { mode: 0o600, flag: "wx" },
);
console.log(`Wrote ${file}.`);
