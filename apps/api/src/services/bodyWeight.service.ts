import type {
  BodyWeightCreateInput,
  BodyWeightEntryDto,
  BodyWeightListQuery,
  BodyWeightTrendDto,
  BodyWeightTrendQuery,
  BodyWeightUpdateInput,
} from "@aurafit/shared";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { addDays, daysBetween, resolveRange, todayIn } from "../utils/dates.js";
import { buildPaginationMeta, toSkipTake } from "../utils/pagination.js";
import { round2 } from "./progression.service.js";
import { userTimeZone } from "./stats.service.js";

/** Days in the moving average (the day itself and the 6 before it). */
export const TREND_WINDOW_DAYS = 7;

/** A DATE column comes back as UTC midnight. */
const asDate = (date: string) => new Date(`${date}T00:00:00Z`);
const dateString = (d: Date) => d.toISOString().slice(0, 10);

function toDto(e: { id: string; date: Date; weightKg: Prisma.Decimal }): BodyWeightEntryDto {
  return { id: e.id, date: dateString(e.date), weightKg: e.weightKg.toNumber() };
}

async function assertNotFuture(userId: string, date: string) {
  if (date > todayIn(await userTimeZone(userId))) {
    throw new AppError(422, "Validation failed", [
      { field: "body.date", message: "The date cannot be in the future" },
    ]);
  }
}

/** One entry per day: a second one for the same day is a conflict (edit the first instead). */
async function withDateConflict<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw AppError.conflict(
        "You already logged your body weight for this date. Edit that entry instead.",
      );
    }
    throw err;
  }
}

async function findOwnEntry(userId: string, id: string) {
  const entry = await prisma.bodyWeightEntry.findFirst({ where: { id, userId } });
  if (!entry) throw AppError.notFound("Body weight entry not found");
  return entry;
}

export async function listBodyWeight(userId: string, query: BodyWeightListQuery) {
  const where: Prisma.BodyWeightEntryWhereInput = {
    userId,
    ...(query.from || query.to
      ? {
          date: {
            ...(query.from && { gte: asDate(query.from) }),
            ...(query.to && { lte: asDate(query.to) }),
          },
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.bodyWeightEntry.findMany({ where, orderBy: { date: "desc" }, ...toSkipTake(query) }),
    prisma.bodyWeightEntry.count({ where }),
  ]);
  return { items: rows.map(toDto), meta: buildPaginationMeta(query, total) };
}

export async function getBodyWeight(userId: string, id: string) {
  return toDto(await findOwnEntry(userId, id));
}

export async function createBodyWeight(userId: string, input: BodyWeightCreateInput) {
  await assertNotFuture(userId, input.date);
  const entry = await withDateConflict(() =>
    prisma.bodyWeightEntry.create({
      data: { userId, date: asDate(input.date), weightKg: input.weightKg },
    }),
  );
  return toDto(entry);
}

export async function updateBodyWeight(userId: string, id: string, input: BodyWeightUpdateInput) {
  const entry = await findOwnEntry(userId, id);
  if (input.date) await assertNotFuture(userId, input.date);
  const updated = await withDateConflict(() =>
    prisma.bodyWeightEntry.update({
      where: { id: entry.id },
      data: {
        ...(input.date !== undefined && { date: asDate(input.date) }),
        ...(input.weightKg !== undefined && { weightKg: input.weightKg }),
      },
    }),
  );
  return toDto(updated);
}

export async function deleteBodyWeight(userId: string, id: string) {
  const entry = await findOwnEntry(userId, id);
  await prisma.bodyWeightEntry.delete({ where: { id: entry.id } });
}

/**
 * Entries with a 7-day moving average. Daily weight swings by 1–2 kg with
 * water and food, so the average is the honest line to watch.
 */
export function trendPoints(entries: BodyWeightEntryDto[], from: string) {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  return sorted
    .filter((e) => e.date >= from)
    .map((e) => {
      const window = sorted.filter((o) => {
        const age = daysBetween(o.date, e.date);
        return age >= 0 && age < TREND_WINDOW_DAYS;
      });
      const average = window.reduce((sum, o) => sum + o.weightKg, 0) / window.length;
      return { date: e.date, weightKg: e.weightKg, trendKg: round2(average) };
    });
}

export async function getBodyWeightTrend(
  userId: string,
  query: BodyWeightTrendQuery,
): Promise<BodyWeightTrendDto> {
  const today = todayIn(await userTimeZone(userId));
  const range = resolveRange(query.range, today, query);
  // Earlier entries feed the average of the first days in the range.
  const rows = await prisma.bodyWeightEntry.findMany({
    where: {
      userId,
      date: { gte: asDate(addDays(range.from, -(TREND_WINDOW_DAYS - 1))), lte: asDate(range.to) },
    },
    orderBy: { date: "asc" },
  });
  const points = trendPoints(rows.map(toDto), range.from);
  const first = points[0];
  const last = points[points.length - 1];
  return {
    range,
    points,
    changeKg: first && last && points.length >= 2 ? round2(last.trendKg - first.trendKg) : null,
  };
}
