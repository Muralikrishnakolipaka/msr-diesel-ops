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
    "# First administrator. The password must be changed at first sign-in.",
    "ADMIN_MOBILE=9000000001",
    "ADMIN_NAME=Administrator",
    `ADMIN_PASSWORD=${secret(12)}`,
    ...(production ? ["# The name people type, for example diesel.example.com", "DOMAIN=", "# Where Let's Encrypt sends certificate warnings.", "LETSENCRYPT_EMAIL="] : []),
    "",
  ].join("\n"),
  { mode: 0o600, flag: "wx" },
);
console.log(`Wrote ${file}.`);
