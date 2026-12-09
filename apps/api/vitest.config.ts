import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import { getTestDatabaseUrl } from "./tests/test-database.js";

const envFile = path.join(import.meta.dirname, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const testDatabaseUrl = getTestDatabaseUrl();
// The global setup runs in this process and needs the same database.
process.env.TEST_DATABASE_URL = testDatabaseUrl;

export default defineConfig({
  resolve: {
    alias: {
      "@aurafit/shared": path.join(import.meta.dirname, "../../packages/shared/src/index.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    // Test files share one database; run them one at a time.
    fileParallelism: false,
    globalSetup: ["tests/global-setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      FRONTEND_URL: "http://localhost:3000",
      LOG_LEVEL: "silent",
      BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters-long",
      TRUST_PROXY: "loopback", // lets each test pick its client IP via X-Forwarded-For
    },
  },
});
