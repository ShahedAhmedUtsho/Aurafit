import type {
  PaginationQuery,
  RoutineCreateInput,
  RoutineDto,
  RoutineExerciseInput,
  RoutineListQuery,
  RoutineUpdateInput,
} from "@aurafit/shared";
import { api, apiPage } from "./client";

export const listRoutines = (query: Partial<RoutineListQuery> = {}) =>
  apiPage<RoutineDto>("/routines", { query });

export const getRoutine = (id: string) => api<RoutineDto>(`/routines/${id}`);

export const createRoutine = (input: RoutineCreateInput) =>
  api<RoutineDto>("/routines", { method: "POST", body: input });

export const updateRoutine = (id: string, input: RoutineUpdateInput) =>
  api<RoutineDto>(`/routines/${id}`, { method: "PATCH", body: input });

export const replaceRoutineExercises = (id: string, exercises: RoutineExerciseInput[]) =>
  api<RoutineDto>(`/routines/${id}/exercises`, { method: "PUT", body: { exercises } });

export const duplicateRoutine = (id: string) =>
  api<RoutineDto>(`/routines/${id}/duplicate`, { method: "POST" });

/** "Delete" archives; past workouts keep their link. */
export const archiveRoutine = (id: string) =>
  api<RoutineDto>(`/routines/${id}`, { method: "DELETE" });

export const restoreRoutine = (id: string) =>
  api<RoutineDto>(`/routines/${id}/restore`, { method: "POST" });

export const listTemplates = (query: Partial<PaginationQuery> = {}) =>
  apiPage<RoutineDto>("/routines/templates", { query });

export const copyTemplate = (id: string) =>
  api<RoutineDto>(`/routines/templates/${id}/copy`, { method: "POST" });
