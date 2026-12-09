import type {
  AdminExerciseListQuery,
  AdminOverviewDto,
  AdminOverviewQuery,
  AdminUserDetailDto,
  AdminUserDto,
  AdminUserListQuery,
  RoutineDto,
  ExerciseCreateInput,
  ExerciseDto,
  ExerciseUpdateInput,
} from "@aurafit/shared";
import { api, apiPage } from "./client";

export const listAdminUsers = (query: Partial<AdminUserListQuery> = {}, signal?: AbortSignal) =>
  apiPage<AdminUserDto>("/admin/users", { query, signal });

export const getAdminOverview = (query: Partial<AdminOverviewQuery> = {}) =>
  api<AdminOverviewDto>("/admin/overview", { query });

/** One user's profile and activity. Each view is written to the security log. */
export const getAdminUser = (id: string) => api<AdminUserDetailDto>(`/admin/users/${id}`);

/** A user's routines, read-only. */
export const listUserRoutines = (id: string) =>
  apiPage<RoutineDto>(`/admin/users/${id}/routines`, { query: { limit: 50 } });

export const suspendUser = (id: string) =>
  api<AdminUserDto>(`/admin/users/${id}/suspend`, { method: "POST" });

export const unsuspendUser = (id: string) =>
  api<AdminUserDto>(`/admin/users/${id}/unsuspend`, { method: "POST" });

export const listSharedExercises = (
  query: Partial<AdminExerciseListQuery> = {},
  signal?: AbortSignal,
) => apiPage<ExerciseDto>("/admin/exercises", { query, signal });

export const createSharedExercise = (input: ExerciseCreateInput) =>
  api<ExerciseDto>("/admin/exercises", { method: "POST", body: input });

export const updateSharedExercise = (id: string, input: ExerciseUpdateInput) =>
  api<ExerciseDto>(`/admin/exercises/${id}`, { method: "PATCH", body: input });

export const archiveSharedExercise = (id: string) =>
  api<ExerciseDto>(`/admin/exercises/${id}/archive`, { method: "POST" });

export const restoreSharedExercise = (id: string) =>
  api<ExerciseDto>(`/admin/exercises/${id}/restore`, { method: "POST" });
