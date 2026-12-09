import { execFileSync } from "node:child_process";
import pg from "pg";
import { getTestDatabaseUrl } from "./test-database.js";

/** Runs once before all tests: create the test database if needed and apply migrations. */
export default async function setup() {
  const url = getTestDatabaseUrl();
  const dbName = new URL(url).pathname.slice(1); // validated as /^\w+_test$/

  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      "Cannot connect to PostgreSQL for tests. Is the database running? Try: docker compose up -d db",
      { cause: error },
    );
  }
  try {
    const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
