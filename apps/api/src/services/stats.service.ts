/**
 * Progress numbers. Everything is added up in PostgreSQL; only totals and
 * one row per workout (or per day, or per muscle) leave the database.
 * Days and weeks are the user's own, from UserSettings.timezone.
 */
import type {
  CalendarMonthDto,
  DateRangeDto,
  ExerciseSessionDto,
  ExerciseSessionPointDto,
  ExerciseStatsDto,
  ExerciseStatsQuery,
  MuscleVolumeWeekDto,
  PersonalRecordDto,
  PersonalRecordType,
  RecentPersonalRecordDto,
  StatsOverviewDto,
  StatsRangeQuery,
  TrainedExerciseDto,
  TrainedExercisesQuery,
} from "@aurafit/shared";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { buildPaginationMeta } from "../utils/pagination.js";
import {
  addDays,
  endOfMonth,
  resolveRange,
  startOfWeek,
  toLocalDate,
  todayIn,
  weekStreaks,
} from "../utils/dates.js";
import { visibleTo } from "./exercise.service.js";
import { round2 } from "./progression.service.js";
import { setInclude, toSetDto } from "./workout.service.js";

/** The user's timezone. UTC if none is set. */
export async function userTimeZone(userId: string): Promise<string> {
  const settings = await prisma.userSettings.findUnique({
    where: { userId },
    select: { timezone: true },
  });
  return settings?.timezone ?? "UTC";
}

/** SQL: the local calendar date of a UTC timestamp column. */
const localDay = (column: Prisma.Sql, tz: string) =>
  Prisma.sql`((${column} AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::date`;

const inRange = (column: Prisma.Sql, tz: string, range: DateRangeDto) =>
  Prisma.sql`${localDay(column, tz)} BETWEEN ${range.from}::date AND ${range.to}::date`;

const W_STARTED = Prisma.sql`w."startedAt"`;

// ─── Overview ────────────────────────────────────────────────────────────────

export async function getOverview(
  userId: string,
  query: StatsRangeQuery,
): Promise<StatsOverviewDto> {
  const tz = await userTimeZone(userId);
  const today = todayIn(tz);
  const range = resolveRange(query.range, today, query);
  const inPeriod = inRange(W_STARTED, tz, range);

  const [[workouts], [sets], weeks, records] = await Promise.all([
    prisma.$queryRaw<{ workoutCount: number; durationSeconds: number }[]>`
      SELECT count(*)::int AS "workoutCount",
             coalesce(sum(extract(epoch FROM (w."finishedAt" - w."startedAt"))), 0)::float8 AS "durationSeconds"
      FROM "Workout" w
      WHERE w."userId" = ${userId} AND w.status = 'COMPLETED' AND ${inPeriod}`,
    prisma.$queryRaw<{ setCount: number; volumeKg: number }[]>`
      SELECT count(*)::int AS "setCount",
             coalesce(sum(s."weightKg" * s.reps), 0)::float8 AS "volumeKg"
      FROM "SetLog" s
      JOIN "WorkoutExercise" we ON we.id = s."workoutExerciseId"
      JOIN "Workout" w ON w.id = we."workoutId"
      WHERE w."userId" = ${userId} AND w.status = 'COMPLETED' AND ${inPeriod}
        AND s."completedAt" IS NOT NULL AND s."setType" <> 'WARMUP'`,
    // Streaks are all time, not limited to the range.
    prisma.$queryRaw<{ week: string }[]>`
      SELECT DISTINCT to_char(date_trunc('week', (w."startedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS week
      FROM "Workout" w
      WHERE w."userId" = ${userId} AND w.status = 'COMPLETED'`,
    prisma.$queryRaw<
      {
        id: string;
        exerciseId: string;
        exerciseName: string;
        type: PersonalRecordType;
        value: Prisma.Decimal;
        weightKg: Prisma.Decimal | null;
        previousValue: Prisma.Decimal;
        achievedAt: Date;
        workoutId: string;
      }[]
    >`
      SELECT pr.id, pr."exerciseId", e.name AS "exerciseName", pr.type, pr.value, pr."weightKg",
             pr."previousValue", pr."achievedAt", we."workoutId"
      FROM "PersonalRecord" pr
      JOIN "Exercise" e ON e.id = pr."exerciseId"
      JOIN "SetLog" s ON s.id = pr."setLogId"
      JOIN "WorkoutExercise" we ON we.id = s."workoutExerciseId"
      WHERE pr."userId" = ${userId} AND pr."previousValue" IS NOT NULL
        AND ${inRange(Prisma.sql`pr."achievedAt"`, tz, range)}
      ORDER BY pr."achievedAt" DESC, pr.type
      LIMIT 10`,
  ]);

  const streaks = weekStreaks(
    weeks.map((w) => w.week),
    startOfWeek(today),
  );

  return {
    range,
    timezone: tz,
    workoutCount: workouts?.workoutCount ?? 0,
    totalVolumeKg: round2(sets?.volumeKg ?? 0),
    totalDurationSeconds: Math.round(workouts?.durationSeconds ?? 0),
    setCount: sets?.setCount ?? 0,
    currentStreakWeeks: streaks.current,
    longestStreakWeeks: streaks.longest,
    recentPersonalRecords: records.map((r): RecentPersonalRecordDto => ({
      id: r.id,
      exerciseId: r.exerciseId,
      exerciseName: r.exerciseName,
      type: r.type,
      value: r.value.toNumber(),
      weightKg: r.weightKg?.toNumber() ?? null,
      previousValue: r.previousValue.toNumber(),
      achievedAt: r.achievedAt.toISOString(),
      workoutId: r.workoutId,
    })),
  };
}

// ─── Weekly sets per muscle ──────────────────────────────────────────────────

/**
 * Hard sets per muscle group in one week: each completed WORKING set counts 1
 * for every primary muscle of the exercise and 0.5 for every secondary one.
 * Warm-ups and drop sets are not hard sets.
 */
export async function getMuscleVolume(
  userId: string,
  weekStartInput?: string,
): Promise<MuscleVolumeWeekDto> {
  const tz = await userTimeZone(userId);
  const weekStart = startOfWeek(weekStartInput ?? todayIn(tz));
  const range = { from: weekStart, to: addDays(weekStart, 6) };

  const [groups, rows] = await Promise.all([
    prisma.muscleGroup.findMany({ orderBy: { name: "asc" } }),
    prisma.$queryRaw<{ muscleGroupId: string; primarySets: number; secondarySets: number }[]>`
      SELECT em."muscleGroupId",
             count(*) FILTER (WHERE em.role = 'PRIMARY')::int AS "primarySets",
             count(*) FILTER (WHERE em.role = 'SECONDARY')::int AS "secondarySets"
      FROM "SetLog" s
      JOIN "WorkoutExercise" we ON we.id = s."workoutExerciseId"
      JOIN "Workout" w ON w.id = we."workoutId"
      JOIN "ExerciseMuscle" em ON em."exerciseId" = we."exerciseId"
      WHERE w."userId" = ${userId} AND w.status = 'COMPLETED' AND ${inRange(W_STARTED, tz, range)}
        AND s."completedAt" IS NOT NULL AND s."setType" = 'WORKING'
      GROUP BY em."muscleGroupId"`,
  ]);

  const byGroup = new Map(rows.map((r) => [r.muscleGroupId, r]));
  const muscles = groups
    .map((g) => {
      const row = byGroup.get(g.id);
      const primarySets = row?.primarySets ?? 0;
      const secondarySets = row?.secondarySets ?? 0;
      return {
        muscleGroupId: g.id,
        name: g.name,
        sets: primarySets + secondarySets * 0.5,
        primarySets,
        secondarySets,
      };
    })
    .sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name));

  return { weekStart: range.from, weekEnd: range.to, timezone: tz, muscles };
}

// ─── One exercise ────────────────────────────────────────────────────────────

interface SeriesRow {
  workoutId: string;
  date: string;
  startedAt: Date;
  bestE1rmKg: number | null;
  topWeightKg: number | null;
  volumeKg: number;
  workingSets: number;
  bestReps: number | null;
  totalReps: number;
  bestDurationSeconds: number | null;
  totalDurationSeconds: number;
  totalDistanceMeters: number;
}

/**
 * The best record values right now: the highest of each type, and for reps
 * at a weight only the weights not beaten by a heavier one with as many reps.
 */
function currentBests(records: PersonalRecordDto[]): PersonalRecordDto[] {
  const best = new Map<PersonalRecordType, PersonalRecordDto>();
  const reps: PersonalRecordDto[] = [];
  for (const r of records) {
    if (r.type === "MAX_REPS_AT_WEIGHT") {
      reps.push(r);
      continue;
    }
    const current = best.get(r.type);
    if (!current || r.value > current.value) best.set(r.type, r);
  }

  const repBests = new Map<number, PersonalRecordDto>();
  for (const r of reps) {
    const current = repBests.get(r.weightKg ?? 0);
    if (!current || r.value > current.value) repBests.set(r.weightKg ?? 0, r);
  }
  const front = [...repBests.values()]
    .filter(
      (r) =>
        ![...repBests.values()].some(
          (other) => (other.weightKg ?? 0) > (r.weightKg ?? 0) && other.value >= r.value,
        ),
    )
    .sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0));

  const order: PersonalRecordType[] = ["MAX_WEIGHT", "E1RM", "SET_VOLUME"];
  return [...order.flatMap((t) => (best.has(t) ? [best.get(t)!] : [])), ...front];
}

export async function getExerciseStats(
  userId: string,
  exerciseId: string,
  query: ExerciseStatsQuery,
): Promise<ExerciseStatsDto> {
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, ...visibleTo(userId) },
    select: {
      id: true,
      name: true,
      type: true,
      muscles: {
        select: { role: true, muscleGroup: { select: { name: true } } },
        orderBy: [{ role: "asc" }, { muscleGroup: { name: "asc" } }],
      },
    },
  });
  if (!exercise) throw AppError.notFound("Exercise not found");

  const tz = await userTimeZone(userId);
  const range = query.range ? resolveRange(query.range, todayIn(tz), query) : null;
  const rangeFilter = range ? Prisma.sql`AND ${inRange(W_STARTED, tz, range)}` : Prisma.empty;

  // e1RM matches the engine: Epley for 2–12 reps, a single counts as lifted.
  const working = Prisma.sql`s."setType" = 'WORKING'`;
  const [series, recordRows, recent] = await Promise.all([
    prisma.$queryRaw<SeriesRow[]>`
      SELECT w.id AS "workoutId",
             to_char(${localDay(W_STARTED, tz)}, 'YYYY-MM-DD') AS date,
             w."startedAt",
             max(CASE WHEN ${working} AND s."weightKg" > 0 AND s.reps BETWEEN 1 AND 12 THEN
                   CASE WHEN s.reps = 1 THEN s."weightKg" ELSE s."weightKg" * (1 + s.reps / 30.0) END
                 END)::float8 AS "bestE1rmKg",
             max(CASE WHEN ${working} AND s.reps >= 1 THEN s."weightKg" END)::float8 AS "topWeightKg",
             coalesce(sum(CASE WHEN s."setType" <> 'WARMUP' THEN s."weightKg" * s.reps END), 0)::float8 AS "volumeKg",
             count(*) FILTER (WHERE ${working})::int AS "workingSets",
             max(CASE WHEN ${working} THEN s.reps END)::int AS "bestReps",
             coalesce(sum(CASE WHEN s."setType" <> 'WARMUP' THEN s.reps END), 0)::int AS "totalReps",
             max(CASE WHEN ${working} THEN s."durationSeconds" END)::int AS "bestDurationSeconds",
             coalesce(sum(CASE WHEN s."setType" <> 'WARMUP' THEN s."durationSeconds" END), 0)::int AS "totalDurationSeconds",
             coalesce(sum(CASE WHEN s."setType" <> 'WARMUP' THEN s."distanceMeters" END), 0)::int AS "totalDistanceMeters"
      FROM "SetLog" s
      JOIN "WorkoutExercise" we ON we.id = s."workoutExerciseId"
      JOIN "Workout" w ON w.id = we."workoutId"
      WHERE w."userId" = ${userId} AND w.status = 'COMPLETED' AND we."exerciseId" = ${exercise.id}
        AND s."completedAt" IS NOT NULL ${rangeFilter}
      GROUP BY w.id
      ORDER BY w."startedAt" ASC`,
    prisma.personalRecord.findMany({
      where: { userId, exerciseId: exercise.id },
      orderBy: [{ achievedAt: "desc" }, { type: "asc" }],
      include: { setLog: { select: { workoutExercise: { select: { workoutId: true } } } } },
    }),
    prisma.workoutExercise.findMany({
      where: { exerciseId: exercise.id, workout: { userId, status: "COMPLETED" } },
      orderBy: [{ workout: { startedAt: "desc" } }, { position: "asc" }],
      take: 30,
      select: {
        workout: { select: { id: true, name: true, startedAt: true } },
        sets: {
          where: { completedAt: { not: null } },
          orderBy: { position: "asc" },
          include: setInclude,
        },
      },
    }),
  ]);

  const personalRecords = recordRows.map((r): PersonalRecordDto => ({
    id: r.id,
    type: r.type,
    value: r.value.toNumber(),
    weightKg: r.weightKg?.toNumber() ?? null,
    previousValue: r.previousValue?.toNumber() ?? null,
    achievedAt: r.achievedAt.toISOString(),
    setLogId: r.setLogId,
    workoutId: r.setLog.workoutExercise.workoutId,
  }));

  const lastSessions: ExerciseSessionDto[] = [];
  for (const row of recent) {
    const current = lastSessions[lastSessions.length - 1];
    if (current?.workoutId === row.workout.id) {
      current.sets.push(...row.sets.map(toSetDto));
      continue;
    }
    if (lastSessions.length === 10) break;
    lastSessions.push({
      workoutId: row.workout.id,
      workoutName: row.workout.name,
      date: toLocalDate(row.workout.startedAt, tz),
      startedAt: row.workout.startedAt.toISOString(),
      sets: row.sets.map(toSetDto),
    });
  }

  return {
    exercise: {
      id: exercise.id,
      name: exercise.name,
      type: exercise.type,
      muscles: exercise.muscles.map((m) => ({ name: m.muscleGroup.name, role: m.role })),
    },
    range,
    timezone: tz,
    series: series.map((s): ExerciseSessionPointDto => ({
      ...s,
      startedAt: s.startedAt.toISOString(),
      bestE1rmKg: s.bestE1rmKg == null ? null : round2(s.bestE1rmKg),
      topWeightKg: s.topWeightKg == null ? null : round2(s.topWeightKg),
      volumeKg: round2(s.volumeKg),
    })),
    bests: currentBests(personalRecords),
    personalRecords,
    lastSessions,
  };
}

// ─── Calendar ────────────────────────────────────────────────────────────────

export async function getCalendar(userId: string, monthInput?: string): Promise<CalendarMonthDto> {
  const tz = await userTimeZone(userId);
  const month = monthInput ?? todayIn(tz).slice(0, 7);
  const range = { from: `${month}-01`, to: endOfMonth(`${month}-01`) };

  const rows = await prisma.$queryRaw<
    { date: string; id: string; name: string; startedAt: Date }[]
  >`
    SELECT to_char(${localDay(W_STARTED, tz)}, 'YYYY-MM-DD') AS date, w.id, w.name, w."startedAt"
    FROM "Workout" w
    WHERE w."userId" = ${userId} AND w.status = 'COMPLETED' AND ${inRange(W_STARTED, tz, range)}
    ORDER BY w."startedAt" ASC`;

  const days: CalendarMonthDto["days"] = [];
  for (const row of rows) {
    let day = days[days.length - 1];
    if (day?.date !== row.date) {
      day = { date: row.date, workouts: [] };
      days.push(day);
    }
    day.workouts.push({ id: row.id, name: row.name, startedAt: row.startedAt.toISOString() });
  }
  return { month, timezone: tz, days };
}

/**
 * Exercises with at least one completed set in a finished workout, most recently
 * trained first. Grouped in PostgreSQL; one row per exercise leaves the database.
 */
export async function listTrainedExercises(userId: string, query: TrainedExercisesQuery) {
  const search = query.search ? `%${query.search.replace(/[\\%_]/g, "\\$&")}%` : null;
  const where = Prisma.sql`
    w."userId" = ${userId}
    AND w.status = 'COMPLETED'
    AND EXISTS (
      SELECT 1 FROM "SetLog" s WHERE s."workoutExerciseId" = we.id AND s."completedAt" IS NOT NULL
    )
    ${search ? Prisma.sql`AND e.name ILIKE ${search}` : Prisma.empty}`;

  const [rows, totals] = await Promise.all([
    prisma.$queryRaw<
      Array<{ exerciseId: string; name: string; type: string; sessions: bigint; last: Date }>
    >`
      SELECT e.id AS "exerciseId", e.name, e.type::text AS type,
             COUNT(DISTINCT w.id) AS sessions, MAX(w."startedAt") AS last
      FROM "WorkoutExercise" we
      JOIN "Workout" w ON w.id = we."workoutId"
      JOIN "Exercise" e ON e.id = we."exerciseId"
      WHERE ${where}
      GROUP BY e.id
      ORDER BY last DESC, e.id ASC
      LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`,
    prisma.$queryRaw<Array<{ total: bigint }>>`
      SELECT COUNT(DISTINCT e.id) AS total
      FROM "WorkoutExercise" we
      JOIN "Workout" w ON w.id = we."workoutId"
      JOIN "Exercise" e ON e.id = we."exerciseId"
      WHERE ${where}`,
  ]);

  const items: TrainedExerciseDto[] = rows.map((r) => ({
    exerciseId: r.exerciseId,
    name: r.name,
    type: r.type as TrainedExerciseDto["type"],
    sessionCount: Number(r.sessions),
    lastPerformedAt: r.last.toISOString(),
  }));
  return { items, meta: buildPaginationMeta(query, Number(totals[0]?.total ?? 0)) };
}
