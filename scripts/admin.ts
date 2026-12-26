// Accounts from the server console. Run through scripts/admin.sh.
import "dotenv/config";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { createAdministrator, removeTwoStep, setPassword } from "../src/features/identity/application/console";
import { connect } from "../src/infrastructure/connect";
import { requireEnv } from "../src/infrastructure/env";

const USAGE = "Usage: admin.sh [--production] create | password | two-step";

// Muted while a password is typed, so it is not shown. Passwords are never taken from the command line.
let muted = false;
const output = new Writable({
  write(chunk, _, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const input = createInterface({ input: process.stdin, output, terminal: Boolean(process.stdin.isTTY) });
const lines = input[Symbol.asyncIterator]();

async function ask(question: string, hidden = false) {
  process.stdout.write(question);
  muted = hidden;
  const { value, done } = await lines.next();
  muted = false;
  if (hidden) process.stdout.write("\n");
  if (done) throw new Error("Cancelled.");
  return hidden ? String(value) : String(value).trim();
}

async function newPassword() {
  const password = await ask("New password (at least 10 characters): ", true);
  if (password !== (await ask("The same password again: ", true))) throw new Error("The two passwords do not match.");
  return password;
}

async function main(command: string | undefined) {
  if (command !== "create" && command !== "password" && command !== "two-step") throw new Error(USAGE);
  const db = connect(requireEnv("MIGRATE_DATABASE_URL"));
  try {
    const mobile = await ask("Mobile number (10 digits): ");
    if (command === "create") {
      const name = await ask("Name: ");
      await createAdministrator(db, { mobile, name, password: await newPassword() });
      console.log("Administrator created. Sign in with that number and password.");
    } else if (command === "password") {
      console.log(`Password changed for ${await setPassword(db, mobile, await newPassword())}. They have been signed out.`);
    } else {
      console.log(`Two-step sign-in removed for ${await removeTwoStep(db, mobile)}. They set it up again at the next sign-in.`);
    }
  } finally {
    input.close();
    await db.$disconnect();
  }
}

main(process.argv[2]).catch((error) => {
  // A refused value explains itself; a stack trace would only bury it.
  console.error(error.issues?.[0]?.message ?? error.message);
  process.exitCode = 1;
});
