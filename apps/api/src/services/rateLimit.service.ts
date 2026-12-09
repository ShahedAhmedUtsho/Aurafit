import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";

interface Limit {
  /** Unique per action and subject, e.g. "delete-account:<userId>". */
  key: string;
  max: number;
  windowMs: number;
}

/**
 * A fixed-window limit for password checks outside Better Auth (which only limits
 * /api/v1/auth/*). Kept in the same RateLimit table, so it survives restarts and
 * is shared between API instances. Throws 429 once `max` attempts were made in the window.
 */
export async function consumeRateLimit({ key, max, windowMs }: Limit): Promise<void> {
  const fullKey = `aurafit:${key}`;
  const now = Date.now();
  const row = await prisma.rateLimit.findUnique({ where: { key: fullKey } });

  if (!row || now - Number(row.lastRequest) > windowMs) {
    await prisma.rateLimit.upsert({
      where: { key: fullKey },
      update: { count: 1, lastRequest: BigInt(now) },
      create: { key: fullKey, count: 1, lastRequest: BigInt(now) },
    });
    return;
  }
  if (row.count >= max) {
    throw new AppError(429, "Too many attempts. Please try again later.");
  }
  // Increment in the database, so parallel requests cannot all read the same count.
  await prisma.rateLimit.update({
    where: { key: fullKey },
    data: { count: { increment: 1 } },
  });
}
