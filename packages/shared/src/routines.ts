import { z } from "zod";
import { booleanQuery, hasAtMostTwoDecimals } from "./common.js";
import type { Equipment, ExerciseType } from "./exercises.js";
import { paginationQuerySchema } from "./pagination.js";

export const ROUTINE_MAX_EXERCISES = 50;

/** One exercise in a routine, with its targets. */
export const routineExerciseInputSchema = z
  .object({
    exerciseId: z.string().min(1).max(64),
    targetSets: z.number().int().min(1).max(20),
    repMin: z.number().int().min(1).max(999),
    repMax: z.number().int().min(1).max(999),
    incrementKg: z
      .number()
      .positive()
      .max(100)
      .refine(hasAtMostTwoDecimals, "Use at most 2 decimal places"),
    restSeconds: z.number().int().min(0).max(3600),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((e) => e.repMin <= e.repMax, {
    path: ["repMax"],
    message: "repMax must be greater than or equal to repMin",
  });
export type RoutineExerciseInput = z.infer<typeof routineExerciseInputSchema>;

const routineExerciseList = z.array(routineExerciseInputSchema).max(ROUTINE_MAX_EXERCISES);

export const routineCreateSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  notes: z.string().trim().max(1000).nullable().optional(),
  exercises: routineExerciseList.default([]),
});
export type RoutineCreateInput = z.infer<typeof routineCreateSchema>;

/** PATCH /routines/:id. The exercise list is replaced with PUT /routines/:id/exercises. */
export const routineUpdateSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100),
    notes: z.string().trim().max(1000).nullable(),
    position: z.number().int().min(0).max(10_000),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type RoutineUpdateInput = z.infer<typeof routineUpdateSchema>;

/** PUT /routines/:id/exercises: the full ordered list (array order = position). */
export const routineExercisesReplaceSchema = z.object({ exercises: routineExerciseList });
export type RoutineExercisesReplaceInput = z.infer<typeof routineExercisesReplaceSchema>;

export const routineListQuerySchema = paginationQuerySchema.extend({
  includeArchived: booleanQuery.default(false),
});
export type RoutineListQuery = z.infer<typeof routineListQuerySchema>;

export interface RoutineExerciseDto {
  id: string;
  position: number;
  exercise: {
    id: string;
    name: string;
    type: ExerciseType;
    equipment: Equipment;
    archivedAt: string | null;
  };
  targetSets: number;
  repMin: number;
  repMax: number;
  incrementKg: number;
  restSeconds: number;
  notes: string | null;
}

export interface RoutineDto {
  id: string;
  name: string;
  notes: string | null;
  position: number;
  isTemplate: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  exercises: RoutineExerciseDto[];
}
