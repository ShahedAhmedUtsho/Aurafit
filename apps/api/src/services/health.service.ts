import type { HealthData } from "@aurafit/shared";
import { prisma } from "../lib/prisma.js";

const DB_TIMEOUT_MS = 2000;

/** Ping the database with a short timeout so a hung connection cannot hang the health check. */
export async function checkDatabase(timeoutMs = DB_TIMEOUT_MS): Promise<HealthData["database"]> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("Database check timed out")), timeoutMs);
  });
  try {
    await Promise.race([prisma.$queryRaw`SELECT 1`, timeout]);
    return "up";
  } catch {
    return "down";
  } finally {
    clearTimeout(timer);
  }
}
