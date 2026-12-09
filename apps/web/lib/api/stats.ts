import type {
  BodyWeightCreateInput,
  BodyWeightEntryDto,
  BodyWeightListQuery,
  BodyWeightTrendDto,
  BodyWeightTrendQuery,
  BodyWeightUpdateInput,
  CalendarMonthDto,
  ExerciseStatsDto,
  ExerciseStatsQuery,
  MuscleVolumeWeekDto,
  StatsOverviewDto,
  StatsRangeQuery,
  TrainedExerciseDto,
  TrainedExercisesQuery,
} from "@aurafit/shared";
import { scopedApiPath } from "@/lib/view-as-paths";
import { api, apiPage } from "./client";

// `as`: a user id, for an admin viewing that user (read-only); omitted = the signed-in user.

export const getOverview = (query: Partial<StatsRangeQuery> = {}, as?: string | null) =>
  api<StatsOverviewDto>(scopedApiPath("/stats/overview", as), { query });

export const getMuscleVolume = (weekStart?: string, as?: string | null) =>
  api<MuscleVolumeWeekDto>(scopedApiPath("/stats/muscle-volume", as), { query: { weekStart } });

export const getExerciseStats = (
  exerciseId: string,
  query: Partial<ExerciseStatsQuery> = {},
  as?: string | null,
) => api<ExerciseStatsDto>(scopedApiPath(`/stats/exercises/${exerciseId}`, as), { query });

export const listTrainedExercises = (
  query: Partial<TrainedExercisesQuery> = {},
  signal?: AbortSignal,
  as?: string | null,
) => apiPage<TrainedExerciseDto>(scopedApiPath("/stats/exercises", as), { query, signal });

export const getCalendar = (month?: string, as?: string | null) =>
  api<CalendarMonthDto>(scopedApiPath("/stats/calendar", as), { query: { month } });

export const listBodyWeight = (query: Partial<BodyWeightListQuery> = {}, as?: string | null) =>
  apiPage<BodyWeightEntryDto>(scopedApiPath("/body-weight", as), { query });

export const getBodyWeightTrend = (query: Partial<BodyWeightTrendQuery> = {}, as?: string | null) =>
  api<BodyWeightTrendDto>(scopedApiPath("/body-weight/trend", as), { query });

export const createBodyWeight = (input: BodyWeightCreateInput) =>
  api<BodyWeightEntryDto>("/body-weight", { method: "POST", body: input });

export const updateBodyWeight = (id: string, input: BodyWeightUpdateInput) =>
  api<BodyWeightEntryDto>(`/body-weight/${id}`, { method: "PATCH", body: input });

export const deleteBodyWeight = (id: string) =>
  api<undefined>(`/body-weight/${id}`, { method: "DELETE" });
