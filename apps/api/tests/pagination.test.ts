import { paginationQuerySchema } from "@aurafit/shared";
import { describe, expect, it } from "vitest";
import { buildPaginationMeta, toSkipTake } from "../src/utils/pagination.js";

describe("pagination", () => {
  it("defaults to page 1, limit 20 and coerces strings from the URL", () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(paginationQuerySchema.parse({ page: "2", limit: "50" })).toEqual({ page: 2, limit: 50 });
  });

  it("rejects limit over 100, page below 1, and non-integers", () => {
    expect(paginationQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: "0" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: "1.5" }).success).toBe(false);
  });

  it("converts to Prisma skip/take", () => {
    expect(toSkipTake({ page: 1, limit: 20 })).toEqual({ skip: 0, take: 20 });
    expect(toSkipTake({ page: 3, limit: 10 })).toEqual({ skip: 20, take: 10 });
  });

  it("builds meta with totalPages rounded up", () => {
    expect(buildPaginationMeta({ page: 2, limit: 20 }, 41)).toEqual({
      page: 2,
      limit: 20,
      total: 41,
      totalPages: 3,
    });
    expect(buildPaginationMeta({ page: 1, limit: 20 }, 0).totalPages).toBe(0);
  });
});
