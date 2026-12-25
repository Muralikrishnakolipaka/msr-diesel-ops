import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Migrations use their own account; the application account cannot change the schema.
  datasource: { url: process.env.MIGRATE_DATABASE_URL ?? "" },
});
