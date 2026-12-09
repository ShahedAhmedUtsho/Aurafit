import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

const valid = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/aurafit",
  FRONTEND_URL: "http://localhost:3000",
};

describe("parseEnv", () => {
  it("applies defaults and coerces PORT", () => {
    expect(parseEnv({ ...valid, PORT: "5000" })).toMatchObject({
      NODE_ENV: "development",
      PORT: 5000,
    });
    expect(parseEnv(valid).PORT).toBe(4000);
  });

  it("fails with one clear message listing every missing or invalid variable", () => {
    expect(() => parseEnv({ PORT: "not-a-port", NODE_ENV: "staging" })).toThrowError(
      /Invalid environment variables:[\s\S]*NODE_ENV[\s\S]*PORT[\s\S]*DATABASE_URL[\s\S]*FRONTEND_URL[\s\S]*\.env\.example/,
    );
  });

  it("normalises FRONTEND_URL to a bare origin for exact CORS matching", () => {
    expect(parseEnv({ ...valid, FRONTEND_URL: "http://localhost:3000/" }).FRONTEND_URL).toBe(
      "http://localhost:3000",
    );
  });

  it("rejects a non-PostgreSQL DATABASE_URL", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "mysql://localhost/db" })).toThrowError(
      /DATABASE_URL: must be a postgresql:\/\/ connection URL/,
    );
  });
});
