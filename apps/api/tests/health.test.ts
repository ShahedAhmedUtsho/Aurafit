import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";

describe("GET /api/v1/health", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns 200 and database up when the database answers", async () => {
    const res = await request(createApp()).get("/api/v1/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: "AuraFit API is healthy",
      data: { database: "up" },
    });
  });

  it("uses the test database, not the development one", async () => {
    const rows = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
    expect(rows[0]?.db).toMatch(/_test$/);
  });

  it("returns 503 when the database query fails", async () => {
    vi.spyOn(prisma, "$queryRaw").mockRejectedValueOnce(new Error("connection refused"));

    const res = await request(createApp()).get("/api/v1/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      success: false,
      message: "AuraFit API is unhealthy: database unreachable",
      data: { database: "down" },
    });
  });

  it("returns 503 instead of hanging when the database does not answer in time", async () => {
    const { checkDatabase } = await import("../src/services/health.service.js");
    vi.spyOn(prisma, "$queryRaw").mockReturnValueOnce(
      new Promise(() => {}) as ReturnType<typeof prisma.$queryRaw>,
    );

    const started = Date.now();
    await expect(checkDatabase(50)).resolves.toBe("down");
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
