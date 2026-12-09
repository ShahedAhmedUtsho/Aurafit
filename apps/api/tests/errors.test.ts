import { paginationQuerySchema } from "@aurafit/shared";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { Prisma } from "../src/generated/prisma/client.js";
import { createLogger } from "../src/lib/logger.js";
import { createGlobalErrorHandler } from "../src/middleware/globalErrorHandler.js";
import { notFound } from "../src/middleware/notFound.js";
import { createRequestLogger } from "../src/middleware/requestLogger.js";
import { validate } from "../src/middleware/validate.js";
import { AppError } from "../src/utils/AppError.js";

/** A small app wired with the real middleware, plus routes that exercise each error path. */
function buildTestApp({ isProduction }: { isProduction: boolean }) {
  const app = express();
  app.use(createRequestLogger(createLogger({ level: "silent" })));
  app.use(express.json({ limit: "100kb" }));

  app.post(
    "/items/:id",
    validate({
      params: z.object({ id: z.string().regex(/^\d+$/, "must be numeric") }),
      query: paginationQuerySchema,
      body: z.object({ name: z.string().min(1, "is required"), reps: z.number().int().max(999) }),
    }),
    (req, res) => {
      res.json({ success: true, data: { params: req.params, query: req.query, body: req.body } });
    },
  );
  app.get("/boom", () => {
    throw new Error("secret database password is hunter2");
  });
  app.get("/async-boom", async () => {
    await Promise.resolve();
    throw new Error("async failure");
  });
  app.get("/app-error", () => {
    throw AppError.forbidden("Admins only");
  });
  app.get("/prisma/:code", (req) => {
    throw new Prisma.PrismaClientKnownRequestError("raw prisma message with SQL details", {
      code: String(req.params.code),
      clientVersion: "test",
    });
  });

  app.use(notFound);
  app.use(createGlobalErrorHandler({ isProduction }));
  return app;
}

describe("404 handler", () => {
  it("returns the standard shape for an unknown route", async () => {
    const res = await request(createApp()).get("/api/v1/does-not-exist");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, message: "Route not found" });
  });
});

describe("validate() middleware", () => {
  const app = buildTestApp({ isProduction: true });

  it("returns 422 with one field message per problem across params, query and body", async () => {
    const res = await request(app).post("/items/abc?limit=500").send({ name: "", reps: 1000 });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe("Validation failed");
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        { field: "params.id", message: "must be numeric" },
        { field: "query.limit", message: expect.any(String) },
        { field: "body.name", message: "is required" },
        { field: "body.reps", message: expect.any(String) },
      ]),
    );
    expect(res.body.errors).toHaveLength(4);
    expect(res.body).not.toHaveProperty("stack");
  });

  it("passes parsed values (coerced, with defaults) to the handler", async () => {
    const res = await request(app).post("/items/42?page=3").send({ name: "Squat", reps: 5 });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      params: { id: "42" },
      query: { page: 3, limit: 20 },
      body: { name: "Squat", reps: 5 },
    });
  });

  it("strips fields that are not in the schema (no mass assignment)", async () => {
    const res = await request(app).post("/items/1").send({ name: "Row", reps: 8, role: "ADMIN" });

    expect(res.status).toBe(200);
    expect(res.body.data.body).toEqual({ name: "Row", reps: 8 });
  });
});

describe("global error handler", () => {
  it("in production: hides the message and stack of unexpected errors", async () => {
    const res = await request(buildTestApp({ isProduction: true })).get("/boom");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Something went wrong" });
    expect(JSON.stringify(res.body)).not.toContain("hunter2");
  });

  it("in production: catches errors thrown by async handlers (Express 5)", async () => {
    const res = await request(buildTestApp({ isProduction: true })).get("/async-boom");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Something went wrong" });
  });

  it("in development: includes the message and stack to help debugging", async () => {
    const res = await request(buildTestApp({ isProduction: false })).get("/boom");

    expect(res.status).toBe(500);
    expect(res.body.message).toContain("hunter2");
    expect(res.body.stack).toContain("Error:");
  });

  it("keeps the status and message of an AppError, even in production", async () => {
    const res = await request(buildTestApp({ isProduction: true })).get("/app-error");

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ success: false, message: "Admins only" });
  });

  it.each([
    ["P2002", 409],
    ["P2025", 404],
    ["P2003", 409],
  ])("maps Prisma %s to %i with a safe message", async (code, status) => {
    const res = await request(buildTestApp({ isProduction: true })).get(`/prisma/${code}`);

    expect(res.status).toBe(status);
    expect(res.body.success).toBe(false);
    expect(res.body.message).not.toContain("SQL");
  });

  it("maps unknown Prisma errors to a generic 500 in production", async () => {
    const res = await request(buildTestApp({ isProduction: true })).get("/prisma/P1001");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Something went wrong" });
  });

  it("returns 400 for malformed JSON", async () => {
    const res = await request(createApp())
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send("{not json");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: "Malformed JSON in request body" });
  });

  it("returns 413 for a JSON body over 100kb", async () => {
    const res = await request(createApp())
      .post("/api/v1/health")
      .set("Content-Type", "application/json")
      .send(JSON.stringify({ data: "x".repeat(110 * 1024) }));

    expect(res.status).toBe(413);
    expect(res.body).toEqual({ success: false, message: "Request body is too large" });
  });
});
