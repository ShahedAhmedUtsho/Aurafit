import type { SecurityEventType } from "../generated/prisma/enums.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";

export interface SecurityEventInput {
  type: SecurityEventType;
  userId: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Write a security log row. Never stores passwords or tokens.
 * A logging failure must not break login, so errors are logged and swallowed.
 */
export async function recordSecurityEvent({ type, userId, ip, userAgent }: SecurityEventInput) {
  try {
    await prisma.securityEvent.create({
      data: {
        type,
        userId,
        ip: ip || null,
        userAgent: userAgent ? userAgent.slice(0, 500) : null,
      },
    });
  } catch (err) {
    logger.error({ err, type }, "Failed to record security event");
  }
}
