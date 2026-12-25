// Writes .env for local Docker use with fresh random secrets. Never overwrites.
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const secret = (bytes = 18) => randomBytes(bytes).toString("base64url");

writeFileSync(
  ".env",
  [
    `MYSQL_ROOT_PASSWORD=${secret()}`,
    `MYSQL_MIGRATE_PASSWORD=${secret()}`,
    `MYSQL_APP_PASSWORD=${secret()}`,
    `BETTER_AUTH_SECRET=${secret(36)}`,
    "# First administrator. The password must be changed at first sign-in.",
    "ADMIN_MOBILE=9000000001",
    "ADMIN_NAME=Administrator",
    `ADMIN_PASSWORD=${secret(12)}`,
    "",
  ].join("\n"),
  { mode: 0o600, flag: "wx" },
);
console.log("Wrote .env.");
