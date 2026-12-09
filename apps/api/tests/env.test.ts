import { describe, expect, it } from "vitest";
import { parseEnv } from "../src/config/env.js";

const valid = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/aurafit",
  FRONTEND_URL: "http://localhost:3000",
  BETTER_AUTH_SECRET: "x".repeat(32),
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

  it("requires a BETTER_AUTH_SECRET of at least 32 characters", () => {
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: "too-short" })).toThrowError(
      /BETTER_AUTH_SECRET: must be at least 32 characters/,
    );
  });

  it("requires RESEND_API_KEY in production", () => {
    expect(() => parseEnv({ ...valid, NODE_ENV: "production" })).toThrowError(
      /RESEND_API_KEY: is required in production/,
    );
    expect(parseEnv({ ...valid, NODE_ENV: "production", RESEND_API_KEY: "re_123" }).NODE_ENV).toBe(
      "production",
    );
  });

  it("allows printed emails in production only with an explicit EMAIL_TRANSPORT=console", () => {
    const prod = { ...valid, NODE_ENV: "production" };
    expect(parseEnv({ ...prod, EMAIL_TRANSPORT: "console" }).EMAIL_TRANSPORT).toBe("console");
    expect(() => parseEnv({ ...prod, EMAIL_TRANSPORT: "resend" })).toThrowError(
      /RESEND_API_KEY: is required when EMAIL_TRANSPORT is "resend"/,
    );
    expect(() => parseEnv({ ...valid, EMAIL_TRANSPORT: "smtp" })).toThrowError(/EMAIL_TRANSPORT/);
  });

  it("parses TRUST_PROXY as a hop count, boolean or name", () => {
    expect(parseEnv({ ...valid, TRUST_PROXY: "1" }).TRUST_PROXY).toBe(1);
    expect(parseEnv({ ...valid, TRUST_PROXY: "false" }).TRUST_PROXY).toBe(false);
    expect(parseEnv(valid).TRUST_PROXY).toBe("loopback");
  });

  it("rejects a non-PostgreSQL DATABASE_URL", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: "mysql://localhost/db" })).toThrowError(
      /DATABASE_URL: must be a postgresql:\/\/ connection URL/,
    );
  });
});
