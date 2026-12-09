import { Writable } from "node:stream";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createLogger } from "../src/lib/logger.js";
import { safeUrl } from "../src/middleware/requestLogger.js";

describe("CORS", () => {
  it("allows the configured FRONTEND_URL with credentials", async () => {
    const res = await request(createApp())
      .options("/api/v1/health")
      .set("Origin", "http://localhost:3000")
      .set("Access-Control-Request-Method", "GET");

    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("does not allow any other origin", async () => {
    const res = await request(createApp())
      .get("/api/v1/health")
      .set("Origin", "https://evil.example");

    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("security headers and request id", () => {
  it("sets helmet headers and hides x-powered-by", async () => {
    const res = await request(createApp()).get("/api/v1/health");

    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });

  it("returns a generated X-Request-Id", async () => {
    const res = await request(createApp()).get("/api/v1/health");

    expect(res.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("reuses a well-formed incoming X-Request-Id and replaces a malformed one", async () => {
    const reused = await request(createApp()).get("/api/v1/health").set("X-Request-Id", "abc-123");
    expect(reused.headers["x-request-id"]).toBe("abc-123");

    const replaced = await request(createApp())
      .get("/api/v1/health")
      .set("X-Request-Id", "<script>alert(1)</script>");
    expect(replaced.headers["x-request-id"]).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("logging", () => {
  it("logs method, url, status and request id, but never cookies or authorization", async () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        lines.push(chunk.toString());
        callback();
      },
    });
    const app = createApp({ logger: createLogger({ destination: sink, level: "info" }) });

    const res = await request(app)
      .get("/api/v1/health")
      .set("Cookie", "session=super-secret-session-token")
      .set("Authorization", "Bearer super-secret-bearer-token");

    const output = lines.join("\n");
    expect(output).toContain(res.headers["x-request-id"]);
    expect(output).toContain('"url":"/api/v1/health"');
    expect(output).toContain('"statusCode":200');
    expect(output).not.toContain("super-secret-session-token");
    expect(output).not.toContain("super-secret-bearer-token");
  });

  it("redacts tokens in logged URLs (email verification and password reset links)", () => {
    expect(safeUrl("/api/v1/auth/verify-email?token=abc.def&callbackURL=%2Fhome")).toBe(
      "/api/v1/auth/verify-email?token=%5BRedacted%5D&callbackURL=%2Fhome",
    );
    expect(safeUrl("/api/v1/auth/reset-password/s3cr3t?callbackURL=%2Freset")).toBe(
      "/api/v1/auth/reset-password/[Redacted]?callbackURL=%2Freset",
    );
    expect(safeUrl("/api/v1/workouts?page=2&limit=10")).toBe("/api/v1/workouts?page=2&limit=10");
  });

  it("redacts passwords and tokens in any logged object", () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        lines.push(chunk.toString());
        callback();
      },
    });
    createLogger({ destination: sink, level: "info" }).info(
      { user: { email: "a@b.c", password: "hunter2" }, auth: { token: "abc.def" } },
      "login attempt",
    );

    const output = lines.join("\n");
    expect(output).toContain("a@b.c");
    expect(output).not.toContain("hunter2");
    expect(output).not.toContain("abc.def");
  });
});
