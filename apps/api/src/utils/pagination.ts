import type { PaginationMeta, PaginationQuery } from "@aurafit/shared";

/** Convert validated ?page&limit into Prisma's skip/take. */
export function toSkipTake({ page, limit }: PaginationQuery) {
  return { skip: (page - 1) * limit, take: limit };
}

export function buildPaginationMeta(
  { page, limit }: PaginationQuery,
  total: number,
): PaginationMeta {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}
