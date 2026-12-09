import type {
  ActiveWorkoutDto,
  ActiveWorkoutExerciseDto,
  FinishWorkoutDto,
  SetCreateInput,
  SetSavedDto,
  SetUpdateInput,
  WorkoutDetailDto,
  WorkoutDto,
  WorkoutExerciseDto,
  WorkoutListItemDto,
  WorkoutListQuery,
  WorkoutStartInput,
  WorkoutUpdateInput,
} from "@aurafit/shared";
import { scopedApiPath } from "@/lib/view-as-paths";
import { api, apiPage } from "./client";

const sets = (workoutId: string, workoutExerciseId: string) =>
  `/workouts/${workoutId}/exercises/${workoutExerciseId}/sets`;

/** Returns the workout already in progress if there is one. */
export const startWorkout = (input: WorkoutStartInput = {}) =>
  api<ActiveWorkoutDto>("/workouts/start", { method: "POST", body: input });

/** null when no workout is in progress. */
export const getActiveWorkout = () => api<ActiveWorkoutDto | null>("/workouts/active");

/** `as`: a user id, for an admin viewing that user (read-only). */
export const listWorkouts = (query: Partial<WorkoutListQuery> = {}, as?: string | null) =>
  apiPage<WorkoutListItemDto>(scopedApiPath("/workouts", as), { query });

export const getWorkout = (id: string, as?: string | null) =>
  api<WorkoutDetailDto>(scopedApiPath(`/workouts/${id}`, as));

export const updateWorkout = (id: string, input: WorkoutUpdateInput) =>
  api<WorkoutDetailDto>(`/workouts/${id}`, { method: "PATCH", body: input });

export const deleteWorkout = (id: string) =>
  api<undefined>(`/workouts/${id}`, { method: "DELETE" });

export const finishWorkout = (id: string) =>
  api<FinishWorkoutDto>(`/workouts/${id}/finish`, { method: "POST" });

export const discardWorkout = (id: string) =>
  api<undefined>(`/workouts/${id}/discard`, { method: "POST" });

export const addWorkoutExercise = (workoutId: string, exerciseId: string, notes?: string) =>
  api<ActiveWorkoutExerciseDto>(`/workouts/${workoutId}/exercises`, {
    method: "POST",
    body: { exerciseId, notes },
  });

export const reorderWorkoutExercises = (workoutId: string, workoutExerciseIds: string[]) =>
  api<WorkoutDto>(`/workouts/${workoutId}/exercises/order`, {
    method: "PUT",
    body: { workoutExerciseIds },
  });

export const updateWorkoutExercise = (workoutId: string, id: string, notes: string | null) =>
  api<WorkoutExerciseDto>(`/workouts/${workoutId}/exercises/${id}`, {
    method: "PATCH",
    body: { notes },
  });

export const removeWorkoutExercise = (workoutId: string, id: string) =>
  api<undefined>(`/workouts/${workoutId}/exercises/${id}`, { method: "DELETE" });

export const addSet = (
  workoutId: string,
  workoutExerciseId: string,
  input: Partial<SetCreateInput>,
) => api<SetSavedDto>(sets(workoutId, workoutExerciseId), { method: "POST", body: input });

export const updateSet = (
  workoutId: string,
  workoutExerciseId: string,
  setId: string,
  input: SetUpdateInput,
) =>
  api<SetSavedDto>(`${sets(workoutId, workoutExerciseId)}/${setId}`, {
    method: "PATCH",
    body: input,
  });

export const deleteSet = (workoutId: string, workoutExerciseId: string, setId: string) =>
  api<undefined>(`${sets(workoutId, workoutExerciseId)}/${setId}`, { method: "DELETE" });
