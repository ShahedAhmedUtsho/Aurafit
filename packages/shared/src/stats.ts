import { z } from "zod";
import { hasAtMostTwoDecimals } from "./common.js";
import type { ExerciseType, MuscleRole } from "./exercises.js";
import { paginationQuerySchema } from "./pagination.js";
import type { PersonalRecordType, SetDto } from "./workouts.js";

/** A calendar date in the user's timezone: YYYY-MM-DD. */
export const localDateSchema = z.iso.date({ error: "Use a date in the form YYYY-MM-DD" });

/**
 * Stats periods, as calendar periods in the user's timezone (weeks start on Monday):
 * week = this week, month = this month, 3m = this month and the 2 before,
 * year = this year, custom = from..to (both required, inclusive).
 */
export const STATS_RANGES = ["week", "month", "3m", "year", "custom"] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

/** Longest custom range, to keep the queries cheap. */
export const STATS_MAX_RANGE_DAYS = 366 * 5;

const rangeFields = {
  range: z.enum(STATS_RANGES).default("week"),
  from: localDateSchema.optional(),
  to: localDateSchema.optional(),
};

function checkRange(q: { range: StatsRange; from?: string; to?: string }, ctx: z.RefinementCtx) {
  if (q.range === "custom") {
    if (!q.from)
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: "from is required for a custom range",
      });
    if (!q.to)
      ctx.addIssue({ code: "custom", path: ["to"], message: "to is required for a custom range" });
  } else if (q.from || q.to) {
    ctx.addIssue({ code: "custom", path: ["range"], message: "from and to need range=custom" });
  }
  if (q.from && q.to) {
    const days = (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000;
    if (days < 0)
      ctx.addIssue({ code: "custom", path: ["to"], message: "to must be on or after from" });
    if (days > STATS_MAX_RANGE_DAYS) {
      ctx.addIssue({ code: "custom", path: ["to"], message: "The range can be at most 5 years" });
    }
  }
}

export const statsRangeQuerySchema = z.object(rangeFields).superRefine(checkRange);
export type StatsRangeQuery = z.infer<typeof statsRangeQuerySchema>;

/** /stats/exercises/:id: all time unless a range is given. */
export const exerciseStatsQuerySchema = z
  .object({ ...rangeFields, range: z.enum(STATS_RANGES).optional() })
  .superRefine((q, ctx) => {
    if (q.range) checkRange({ ...q, range: q.range }, ctx);
    else if (q.from || q.to) {
      ctx.addIssue({ code: "custom", path: ["range"], message: "from and to need range=custom" });
    }
  });
export type ExerciseStatsQuery = z.infer<typeof exerciseStatsQuerySchema>;

export const muscleVolumeQuerySchema = z.object({
  /** Any date in the week (it is moved back to that week's Monday). Default: this week. */
  weekStart: localDateSchema.optional(),
});
export type MuscleVolumeQuery = z.infer<typeof muscleVolumeQuerySchema>;

export const calendarQuerySchema = z.object({
  /** YYYY-MM. Default: this month. */
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use a month in the form YYYY-MM")
    .optional(),
});
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;

export interface DateRangeDto {
  from: string;
  to: string;
}

export interface RecentPersonalRecordDto {
  id: string;
  exerciseId: string;
  exerciseName: string;
  type: PersonalRecordType;
  value: number;
  weightKg: number | null;
  previousValue: number;
  achievedAt: string;
  workoutId: string;
}

export interface StatsOverviewDto {
  range: DateRangeDto;
  timezone: string;
  workoutCount: number;
  /** Working and drop sets (weight × reps); warm-ups excluded. */
  totalVolumeKg: number;
  totalDurationSeconds: number;
  /** Completed working and drop sets. */
  setCount: number;
  /** Weeks in a row with at least one workout, up to this week (or last week, if this week has none yet). */
  currentStreakWeeks: number;
  longestStreakWeeks: number;
  /** Records broken in the range, newest first (first-time baselines are not records). */
  recentPersonalRecords: RecentPersonalRecordDto[];
}

export interface MuscleVolumeDto {
  muscleGroupId: string;
  name: string;
  /** primary sets × 1 + secondary sets × 0.5 */
  sets: number;
  primarySets: number;
  secondarySets: number;
}

export interface MuscleVolumeWeekDto {
  weekStart: string;
  weekEnd: string;
  timezone: string;
  /** Every muscle group, most sets first (0 included, so gaps are visible). */
  muscles: MuscleVolumeDto[];
}

export interface ExerciseSessionPointDto {
  workoutId: string;
  date: string;
  startedAt: string;
  /** Best Epley estimate of the session (1–12 rep working sets); null if none. */
  bestE1rmKg: number | null;
  topWeightKg: number | null;
  /** Working and drop sets. */
  volumeKg: number;
  workingSets: number;
  bestReps: number | null;
  totalReps: number;
  bestDurationSeconds: number | null;
  totalDurationSeconds: number;
  totalDistanceMeters: number;
}

export interface PersonalRecordDto {
  id: string;
  type: PersonalRecordType;
  value: number;
  weightKg: number | null;
  /** null = the first time (a starting point, not a broken record). */
  previousValue: number | null;
  achievedAt: string;
  setLogId: string;
  workoutId: string;
}

export interface ExerciseSessionDto {
  workoutId: string;
  workoutName: string;
  date: string;
  startedAt: string;
  sets: SetDto[];
}

export interface ExerciseStatsDto {
  exercise: {
    id: string;
    name: string;
    type: ExerciseType;
    muscles: { name: string; role: MuscleRole }[];
  };
  range: DateRangeDto | null;
  timezone: string;
  /** One point per workout, oldest first. */
  series: ExerciseSessionPointDto[];
  /** The current best of each record (for reps at a weight: one per weight). */
  bests: PersonalRecordDto[];
  /** Every record row, newest first, baselines included. */
  personalRecords: PersonalRecordDto[];
  /** Newest first, at most 10. */
  lastSessions: ExerciseSessionDto[];
}

/** GET /stats/exercises: the exercises the user has logged, most recent first. */
export const trainedExercisesQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
});
export type TrainedExercisesQuery = z.infer<typeof trainedExercisesQuerySchema>;

export interface TrainedExerciseDto {
  exerciseId: string;
  name: string;
  type: ExerciseType;
  /** Finished workouts with at least one completed set of it. */
  sessionCount: number;
  lastPerformedAt: string;
}

export interface CalendarDayDto {
  date: string;
  workouts: { id: string; name: string; startedAt: string }[];
}

export interface CalendarMonthDto {
  month: string;
  timezone: string;
  days: CalendarDayDto[];
}

// ─── Body weight ─────────────────────────────────────────────────────────────

const bodyWeightKg = z
  .number()
  .min(20, "Body weight must be at least 20 kg")
  .max(500, "Body weight must be at most 500 kg")
  .refine(hasAtMostTwoDecimals, "Use at most 2 decimal places");

export const bodyWeightCreateSchema = z.object({
  date: localDateSchema,
  weightKg: bodyWeightKg,
});
export type BodyWeightCreateInput = z.infer<typeof bodyWeightCreateSchema>;

export const bodyWeightUpdateSchema = bodyWeightCreateSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type BodyWeightUpdateInput = z.infer<typeof bodyWeightUpdateSchema>;

export const bodyWeightListQuerySchema = paginationQuerySchema
  .extend({ from: localDateSchema.optional(), to: localDateSchema.optional() })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    path: ["to"],
    message: "to must be on or after from",
  });
export type BodyWeightListQuery = z.infer<typeof bodyWeightListQuerySchema>;

/** GET /body-weight/trend: same periods as stats, default the last 3 months. */
export const bodyWeightTrendQuerySchema = z
  .object({ ...rangeFields, range: z.enum(STATS_RANGES).default("3m") })
  .superRefine(checkRange);
export type BodyWeightTrendQuery = z.infer<typeof bodyWeightTrendQuerySchema>;

export interface BodyWeightEntryDto {
  id: string;
  date: string;
  weightKg: number;
}

export interface BodyWeightTrendPointDto {
  date: string;
  weightKg: number;
  /** Average of the entries in the 7 days up to and including this date. */
  trendKg: number;
}

export interface BodyWeightTrendDto {
  range: DateRangeDto;
  points: BodyWeightTrendPointDto[];
  /** Trend at the end minus trend at the start; null with fewer than 2 entries. */
  changeKg: number | null;
}

// ─── Export ──────────────────────────────────────────────────────────────────

export const exportQuerySchema = z.object({
  format: z.enum(["json", "csv"]).default("json"),
});
export type ExportQuery = z.infer<typeof exportQuerySchema>;
