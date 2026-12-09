import {
  EQUIPMENT,
  EXERCISE_TYPES,
  ROUTINE_MAX_EXERCISES,
  type ExerciseDto,
  type ExerciseType,
  type RoutineDto,
  type RoutineExerciseInput,
  type UserSettingsData,
} from "@aurafit/shared";
import { z } from "zod";
import { fromKg, toKg, type WeightUnit } from "@/lib/units";

const whole = (label: string, min: number, max: number) =>
  z
    .number({ error: `Enter ${label}` })
    .int("Use a whole number")
    .min(min, `At least ${min}`)
    .max(max, `At most ${max}`);

/**
 * One exercise row as the form holds it. `increment` is in the user's unit
 * (kg or lb); it becomes incrementKg only when sent to the API.
 */
export const builderExerciseSchema = z
  .object({
    exerciseId: z.string().min(1),
    name: z.string(),
    type: z.enum(EXERCISE_TYPES),
    equipment: z.enum(EQUIPMENT),
    archived: z.boolean(),
    targetSets: whole("the sets", 1, 20),
    repMin: whole("a number", 1, 999),
    repMax: whole("a number", 1, 999),
    increment: z
      .number({ error: "Enter the increment" })
      .positive("Must be more than 0")
      .max(200, "That increment is too large"),
    restSeconds: whole("the rest", 0, 3600),
    notes: z.string().trim().max(500, "Use at most 500 characters"),
  })
  .refine((e) => e.repMin <= e.repMax, {
    path: ["repMax"],
    message: "Can't be lower than the minimum",
  });
export type BuilderExercise = z.infer<typeof builderExerciseSchema>;

export const builderSchema = z.object({
  name: z.string().trim().min(1, "Give the routine a name").max(100, "Use at most 100 characters"),
  notes: z.string().trim().max(1000, "Use at most 1000 characters"),
  exercises: z
    .array(builderExerciseSchema)
    .max(ROUTINE_MAX_EXERCISES, `A routine can have up to ${ROUTINE_MAX_EXERCISES} exercises`),
});
export type BuilderValues = z.infer<typeof builderSchema>;

type Settings = Pick<UserSettingsData, "unit" | "defaultIncrementKg" | "defaultRestSeconds">;

/** Sensible starting targets for a newly added exercise. */
export function newRow(exercise: ExerciseDto, settings: Settings): BuilderExercise {
  const base = {
    exerciseId: exercise.id,
    name: exercise.name,
    type: exercise.type,
    equipment: exercise.equipment,
    archived: Boolean(exercise.archivedAt),
    increment: fromKg(settings.defaultIncrementKg, settings.unit),
    restSeconds: settings.defaultRestSeconds,
    notes: "",
  };
  const targets: Record<ExerciseType, Pick<BuilderExercise, "targetSets" | "repMin" | "repMax">> = {
    WEIGHT_REPS: { targetSets: 3, repMin: 8, repMax: 12 },
    BODYWEIGHT_REPS: { targetSets: 3, repMin: 8, repMax: 15 },
    // For timed exercises the range is the hold time in seconds.
    DURATION: { targetSets: 3, repMin: 30, repMax: 60 },
    DISTANCE_TIME: { targetSets: 1, repMin: 1, repMax: 1 },
  };
  return { ...base, ...targets[exercise.type] };
}

export function toBuilderValues(routine: RoutineDto | undefined, unit: WeightUnit): BuilderValues {
  return {
    name: routine?.name ?? "",
    notes: routine?.notes ?? "",
    exercises:
      routine?.exercises.map((re) => ({
        exerciseId: re.exercise.id,
        name: re.exercise.name,
        type: re.exercise.type,
        equipment: re.exercise.equipment,
        archived: Boolean(re.exercise.archivedAt),
        targetSets: re.targetSets,
        repMin: re.repMin,
        repMax: re.repMax,
        increment: fromKg(re.incrementKg, unit),
        restSeconds: re.restSeconds,
        notes: re.notes ?? "",
      })) ?? [],
  };
}

export function toExerciseInputs(
  exercises: BuilderExercise[],
  unit: WeightUnit,
): RoutineExerciseInput[] {
  return exercises.map((e) => ({
    exerciseId: e.exerciseId,
    targetSets: e.targetSets,
    repMin: e.repMin,
    repMax: e.repMax,
    // At least 0.01 kg: a tiny lb value must not round down to 0.
    incrementKg: Math.min(100, Math.max(0.01, toKg(e.increment, unit))),
    restSeconds: e.restSeconds,
    notes: e.notes.trim() || null,
  }));
}

/** "body.exercises.2.incrementKg" -> "exercises.2.increment", for setError. */
export function formFieldFromApi(field: string): string | null {
  const path = field.replace(/^body\./, "");
  if (path === "name" || path === "notes") return path;
  const match = /^exercises\.(\d+)\.(\w+)$/.exec(path);
  if (!match) return null;
  const key = match[2] === "incrementKg" ? "increment" : match[2]!;
  const allowed = [
    "exerciseId",
    "targetSets",
    "repMin",
    "repMax",
    "increment",
    "restSeconds",
    "notes",
  ];
  return allowed.includes(key) ? `exercises.${match[1]}.${key}` : null;
}

export const REST_PRESETS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
