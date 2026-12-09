import { z } from "zod";
import { paginationQuerySchema } from "./pagination.js";

export const EXERCISE_TYPES = [
  "WEIGHT_REPS",
  "BODYWEIGHT_REPS",
  "DURATION",
  "DISTANCE_TIME",
] as const;
export type ExerciseType = (typeof EXERCISE_TYPES)[number];

export const EQUIPMENT = [
  "BARBELL",
  "DUMBBELL",
  "CABLE",
  "MACHINE",
  "SMITH_MACHINE",
  "KETTLEBELL",
  "BAND",
  "BODYWEIGHT",
  "CARDIO_MACHINE",
  "OTHER",
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const MUSCLE_ROLES = ["PRIMARY", "SECONDARY"] as const;
export type MuscleRole = (typeof MUSCLE_ROLES)[number];

export const EXERCISE_SCOPES = ["all", "shared", "custom"] as const;

/** GET /exercises query. muscleGroupId matches exercises where that muscle is PRIMARY. */
export const exerciseListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  muscleGroupId: z.string().min(1).max(64).optional(),
  equipment: z.enum(EQUIPMENT).optional(),
  type: z.enum(EXERCISE_TYPES).optional(),
  scope: z.enum(EXERCISE_SCOPES).default("all"),
});
export type ExerciseListQuery = z.infer<typeof exerciseListQuerySchema>;

const exerciseMuscleInputSchema = z.object({
  muscleGroupId: z.string().min(1).max(64),
  role: z.enum(MUSCLE_ROLES),
});

const exerciseFields = {
  name: z.string().trim().min(1, "Name is required").max(100),
  type: z.enum(EXERCISE_TYPES),
  equipment: z.enum(EQUIPMENT),
  instructions: z.string().trim().max(2000).nullable().optional(),
  muscles: z
    .array(exerciseMuscleInputSchema)
    .max(10)
    .refine(
      (muscles) => new Set(muscles.map((m) => m.muscleGroupId)).size === muscles.length,
      "Each muscle group can be listed only once",
    ),
};

/** POST /exercises (custom) and POST /admin/exercises (shared). */
export const exerciseCreateSchema = z.object({
  ...exerciseFields,
  muscles: exerciseFields.muscles.default([]),
});
export type ExerciseCreateInput = z.infer<typeof exerciseCreateSchema>;

/** PATCH: any subset of fields; `muscles`, when given, replaces the whole list. */
export const exerciseUpdateSchema = z
  .object(exerciseFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type ExerciseUpdateInput = z.infer<typeof exerciseUpdateSchema>;

export interface MuscleGroupDto {
  id: string;
  name: string;
}

export interface ExerciseDto {
  id: string;
  name: string;
  type: ExerciseType;
  equipment: Equipment;
  instructions: string | null;
  /** true for the user's own custom exercise, false for the shared library. */
  isCustom: boolean;
  archivedAt: string | null;
  muscles: { id: string; name: string; role: MuscleRole }[];
}
