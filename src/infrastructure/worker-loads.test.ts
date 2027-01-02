import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

// Vitest forgives imports that Node refuses, and a worker that cannot start also makes no backups.
it("loads what sends alerts the way the worker does", () => {
  const out = execFileSync("npx", ["tsx", "-e", 'import("./src/infrastructure/push-send.ts").then((m) => console.log(typeof m.pushSender))'], { encoding: "utf8" });
  expect(out.trim()).toBe("function");
}, 30_000);
