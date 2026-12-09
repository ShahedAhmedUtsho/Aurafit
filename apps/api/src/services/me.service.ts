import type { MeData, SettingsUpdateInput, UserSettingsData } from "@aurafit/shared";
import { verifyPassword } from "better-auth/crypto";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { consumeRateLimit } from "./rateLimit.service.js";

/** The current user and their settings. Fields are picked explicitly: no password data. */
export async function getMe(userId: string): Promise<MeData> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      image: true,
      role: true,
      status: true,
      createdAt: true,
    },
  });
  // Settings are created at sign-up; upsert covers any account created before that hook.
  const settings = await prisma.userSettings.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });

  return {
    user: { ...user, createdAt: user.createdAt.toISOString() },
    settings: toSettingsData(settings),
  };
}

function toSettingsData(settings: {
  unit: UserSettingsData["unit"];
  defaultIncrementKg: { toNumber(): number };
  defaultRestSeconds: number;
  theme: UserSettingsData["theme"];
  timezone: string;
}): UserSettingsData {
  return {
    unit: settings.unit,
    defaultIncrementKg: settings.defaultIncrementKg.toNumber(),
    defaultRestSeconds: settings.defaultRestSeconds,
    theme: settings.theme,
    timezone: settings.timezone,
  };
}

/** PATCH /me/settings. The timezone decides which day and week each workout counts in. */
export async function updateSettings(
  userId: string,
  input: SettingsUpdateInput,
): Promise<UserSettingsData> {
  if (input.timezone) {
    // The stats are grouped by PostgreSQL, so it must know the name too.
    const [known] = await prisma.$queryRaw<{ known: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_timezone_names WHERE name = ${input.timezone}) AS known`;
    if (!known?.known) {
      throw new AppError(422, "Validation failed", [
        { field: "body.timezone", message: "Unknown timezone" },
      ]);
    }
  }
  const data = {
    ...(input.unit !== undefined && { unit: input.unit }),
    ...(input.defaultIncrementKg !== undefined && { defaultIncrementKg: input.defaultIncrementKg }),
    ...(input.defaultRestSeconds !== undefined && { defaultRestSeconds: input.defaultRestSeconds }),
    ...(input.theme !== undefined && { theme: input.theme }),
    ...(input.timezone !== undefined && { timezone: input.timezone }),
  };
  const settings = await prisma.userSettings.upsert({
    where: { userId },
    update: data,
    create: { userId, ...data },
  });
  return toSettingsData(settings);
}

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

/**
 * Permanently delete the account and all its data, after checking the password.
 * The security event is kept without a user id (the user no longer exists).
 */
export async function deleteAccount(userId: string, password: string, meta: RequestMeta) {
  // A stolen session must not be usable to guess the password.
  await consumeRateLimit({ key: `delete-account:${userId}`, max: 5, windowMs: 10 * 60_000 });
  const account = await prisma.account.findFirst({
    where: { userId, providerId: "credential" },
    select: { password: true },
  });
  if (!account?.password) {
    throw AppError.badRequest("This account has no password to confirm with");
  }
  const valid = await verifyPassword({ hash: account.password, password });
  if (!valid) throw AppError.forbidden("Incorrect password");

  await prisma.$transaction([
    prisma.securityEvent.create({
      data: { type: "ACCOUNT_DELETED", userId: null, ip: meta.ip, userAgent: meta.userAgent },
    }),
    // Cascades to settings, sessions, accounts, routines, workouts, sets, PRs,
    // body weight and custom exercises (see prisma/schema.prisma).
    prisma.user.delete({ where: { id: userId } }),
  ]);
}
