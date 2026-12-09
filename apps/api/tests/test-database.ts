/**
 * Tests use their own database so they never touch development data.
 * Default: the dev DATABASE_URL with "_test" appended to the database name.
 * Override with TEST_DATABASE_URL (e.g. in CI).
 */
export function getTestDatabaseUrl(): string {
  const explicit = process.env.TEST_DATABASE_URL;
  const base = explicit ?? process.env.DATABASE_URL;
  if (!base) {
    throw new Error("Set DATABASE_URL (apps/api/.env) or TEST_DATABASE_URL to run the tests.");
  }
  const url = new URL(base);
  if (!explicit) url.pathname = `${url.pathname.replace(/\/$/, "")}_test`;

  const dbName = url.pathname.slice(1);
  if (!/^\w+_test$/.test(dbName)) {
    throw new Error(
      `Refusing to run tests against "${dbName}": the test database name must end in "_test".`,
    );
  }
  return url.toString();
}
