import type {
  ExerciseCreateInput,
  ExerciseDto,
  ExerciseListQuery,
  ExerciseUpdateInput,
  MuscleGroupDto,
} from "@aurafit/shared";
import { api, apiPage } from "./client";

export const listMuscleGroups = () => api<MuscleGroupDto[]>("/muscle-groups");

export const listExercises = (query: Partial<ExerciseListQuery> = {}, signal?: AbortSignal) =>
  apiPage<ExerciseDto>("/exercises", { query, signal });

export const getExercise = (id: string) => api<ExerciseDto>(`/exercises/${id}`);

export const createExercise = (input: ExerciseCreateInput) =>
  api<ExerciseDto>("/exercises", { method: "POST", body: input });

export const updateExercise = (id: string, input: ExerciseUpdateInput) =>
  api<ExerciseDto>(`/exercises/${id}`, { method: "PATCH", body: input });

/** Archived instead of deleted when a workout already used it. */
export const deleteExercise = (id: string) =>
  api<{ archived: boolean }>(`/exercises/${id}`, { method: "DELETE" });
