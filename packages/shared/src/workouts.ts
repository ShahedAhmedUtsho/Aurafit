import { z } from "zod";
import { hasAtMostTwoDecimals } from "./common.js";
import type { Equipment, ExerciseType } from "./exercises.js";
import { paginationQuerySchema } from "./pagination.js";

export const SET_TYPES = ["WARMUP", "WORKING", "DROP"] as const;
export type SetType = (typeof SET_TYPES)[number];

export const WORKOUT_STATUSES = ["IN_PROGRESS", "COMPLETED", "DISCARDED"] as const;
export type WorkoutStatus = (typeof WORKOUT_STATUSES)[number];

export const PERSONAL_RECORD_TYPES = [
  "MAX_WEIGHT",
  "E1RM",
  "MAX_REPS_AT_WEIGHT",
  "SET_VOLUME",
] as const;
export type PersonalRecordType = (typeof PERSONAL_RECORD_TYPES)[number];

/** What the progression engine recommends. `label` is the text shown on the card. */
export const SUGGESTION_KINDS = [
  "FIRST_TIME",
  "INCREASE_WEIGHT",
  "ADD_REP",
  "REPEAT",
  "DELOAD",
  "ADD_LOAD_OR_VARIATION",
  "INCREASE_TIME",
  "LAST_TIME_ONLY",
] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export const WORKOUT_MAX_EXERCISES = 50;
export const WORKOUT_EXERCISE_MAX_SETS = 50;

// ─── Requests ────────────────────────────────────────────────────────────────

const id = z.string().min(1).max(64);

export const workoutStartSchema = z.object({
  routineId: id.optional(),
  name: z.string().trim().min(1).max(100).optional(),
});
export type WorkoutStartInput = z.infer<typeof workoutStartSchema>;

export const workoutExerciseParamsSchema = z.object({ id, workoutExerciseId: id });
export type WorkoutExerciseParams = z.infer<typeof workoutExerciseParamsSchema>;

export const setParamsSchema = z.object({ id, workoutExerciseId: id, setId: id });
export type SetParams = z.infer<typeof setParamsSchema>;

export const workoutExerciseAddSchema = z.object({
  exerciseId: id,
  notes: z.string().trim().max(500).nullable().optional(),
});
export type WorkoutExerciseAddInput = z.infer<typeof workoutExerciseAddSchema>;

export const workoutExerciseUpdateSchema = z.object({
  notes: z.string().trim().max(500).nullable(),
});
export type WorkoutExerciseUpdateInput = z.infer<typeof workoutExerciseUpdateSchema>;

/** The full new order: every workout exercise id exactly once. */
export const workoutExercisesReorderSchema = z.object({
  workoutExerciseIds: z.array(id).min(1).max(WORKOUT_MAX_EXERCISES),
});
export type WorkoutExercisesReorderInput = z.infer<typeof workoutExercisesReorderSchema>;

const weightKg = z
  .number()
  .min(0)
  .max(1000)
  .refine(hasAtMostTwoDecimals, "Use at most 2 decimal places");
const rpe = z
  .number()
  .min(1)
  .max(10)
  .refine((n) => Number.isInteger(n * 2), "RPE goes in steps of 0.5");

const setFields = {
  setType: z.enum(SET_TYPES),
  weightKg: weightKg.nullable(),
  reps: z.number().int().min(0).max(999).nullable(),
  durationSeconds: z.number().int().min(0).max(86_400).nullable(),
  distanceMeters: z.number().int().min(0).max(1_000_000).nullable(),
  rpe: rpe.nullable(),
  /** false = a planned set that is not done yet. Incomplete sets are dropped on finish. */
  completed: z.boolean(),
};

/**
 * Which fields a set needs depends on the exercise type, so that check happens
 * in the service (it knows the exercise). This schema checks ranges only.
 */
export const setCreateSchema = z.object({
  setType: setFields.setType.default("WORKING"),
  weightKg: setFields.weightKg.optional(),
  reps: setFields.reps.optional(),
  durationSeconds: setFields.durationSeconds.optional(),
  distanceMeters: setFields.distanceMeters.optional(),
  rpe: setFields.rpe.optional(),
  completed: setFields.completed.default(true),
});
export type SetCreateInput = z.infer<typeof setCreateSchema>;

export const setUpdateSchema = z
  .object(setFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type SetUpdateInput = z.infer<typeof setUpdateSchema>;

/** PATCH /workouts/:id. Times can be corrected on a finished workout. */
export const workoutUpdateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    notes: z.string().trim().max(2000).nullable(),
    startedAt: z.iso.datetime({ offset: true }),
    finishedAt: z.iso.datetime({ offset: true }),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type WorkoutUpdateInput = z.infer<typeof workoutUpdateSchema>;

/** A date (2026-12-09, the whole day in UTC) or a date-time with an offset. */
const dateOrDateTime = z.union([z.iso.date(), z.iso.datetime({ offset: true })], {
  error: "Use a date (YYYY-MM-DD) or an ISO date-time",
});

export const workoutListQuerySchema = paginationQuerySchema
  .extend({
    /** Inclusive range on startedAt. */
    from: dateOrDateTime.optional(),
    to: dateOrDateTime.optional(),
  })
  .refine((q) => !q.from || !q.to || new Date(q.from) <= new Date(q.to), {
    path: ["to"],
    message: "to must be on or after from",
  });
export type WorkoutListQuery = z.infer<typeof workoutListQuerySchema>;

// ─── Responses ───────────────────────────────────────────────────────────────

export interface Suggestion {
  kind: SuggestionKind;
  /** Short text for the card, e.g. "Increase weight." */
  label: string;
  /** null = no weight to suggest (first time, or not a weighted exercise). */
  suggestedWeightKg: number | null;
  /** One entry per target set. Empty for timed and cardio exercises. */
  suggestedReps: number[];
  /** One entry per target set, for timed exercises only. */
  suggestedDurationSeconds: number[];
  /** Extra advice, e.g. "Last set was max effort." */
  note: string | null;
  /** Why the engine chose this, shown when the user taps the suggestion. */
  reason: string;
}

/** Copied onto each workout exercise when it is added, so later routine edits never change it. */
export interface TargetSnapshot {
  sets: number;
  repMin: number;
  repMax: number;
  incrementKg: number;
  restSeconds: number;
  notes: string | null;
  /** Where the targets came from. */
  source: "routine" | "history" | "default";
  suggestion: Suggestion;
}

export interface SetDto {
  id: string;
  position: number;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rpe: number | null;
  completedAt: string | null;
  /** Records this set broke (first-time baselines are not included). */
  personalRecords: PersonalRecordType[];
}

export interface LastTimeDto {
  workoutId: string;
  date: string;
  sets: SetDto[];
}

export interface WorkoutExerciseDto {
  id: string;
  position: number;
  notes: string | null;
  exercise: { id: string; name: string; type: ExerciseType; equipment: Equipment };
  target: TargetSnapshot | null;
  sets: SetDto[];
}

/** In the active workout each exercise also carries "last time". */
export interface ActiveWorkoutExerciseDto extends WorkoutExerciseDto {
  lastTime: LastTimeDto | null;
}

export interface WorkoutDto<E extends WorkoutExerciseDto = WorkoutExerciseDto> {
  id: string;
  name: string;
  notes: string | null;
  status: WorkoutStatus;
  routineId: string | null;
  startedAt: string;
  finishedAt: string | null;
  exercises: E[];
}
export type ActiveWorkoutDto = WorkoutDto<ActiveWorkoutExerciseDto>;

export interface NewPersonalRecordDto {
  exerciseId: string;
  exerciseName: string;
  type: PersonalRecordType;
  value: number;
  /** The weight it was set at (for MAX_REPS_AT_WEIGHT). */
  weightKg: number | null;
  /** The best before this one. */
  previousValue: number;
  setLogId: string;
}

export interface WorkoutSummaryDto {
  durationSeconds: number | null;
  exerciseCount: number;
  /** Completed working and drop sets. */
  setCount: number;
  warmupSetCount: number;
  /** Sum of weight × reps over completed working and drop sets (warm-ups excluded). */
  totalVolumeKg: number;
  personalRecordCount: number;
}

export interface WorkoutListItemDto {
  id: string;
  name: string;
  status: WorkoutStatus;
  routineId: string | null;
  startedAt: string;
  finishedAt: string | null;
  summary: WorkoutSummaryDto;
}

/** GET /workouts/:id */
export interface WorkoutDetailDto extends WorkoutDto {
  summary: WorkoutSummaryDto;
}

export interface FinishWorkoutDto {
  workout: WorkoutDto;
  summary: WorkoutSummaryDto;
  newPersonalRecords: NewPersonalRecordDto[];
}

/** POST /sets and PATCH /sets/:id: the saved set and any record it just broke. */
export interface SetSavedDto {
  set: SetDto;
  newPersonalRecords: NewPersonalRecordDto[];
}
