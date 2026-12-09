import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 7 does not load .env by itself; use Node's built-in loader (no dotenv needed).
const envFile = path.join(import.meta.dirname, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx --env-file-if-exists=.env prisma/seed.ts",
  },
  datasource: {
    // Empty fallback so `prisma generate` (postinstall) works before .env exists.
    // Commands that need the database fail with a clear Prisma error instead.
    url: process.env.DATABASE_URL ?? "",
  },
});
