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
import { api, apiPage } from "./client";

export const getOverview = (query: Partial<StatsRangeQuery> = {}) =>
  api<StatsOverviewDto>("/stats/overview", { query });

export const getMuscleVolume = (weekStart?: string) =>
  api<MuscleVolumeWeekDto>("/stats/muscle-volume", { query: { weekStart } });

export const getExerciseStats = (exerciseId: string, query: Partial<ExerciseStatsQuery> = {}) =>
  api<ExerciseStatsDto>(`/stats/exercises/${exerciseId}`, { query });

export const listTrainedExercises = (
  query: Partial<TrainedExercisesQuery> = {},
  signal?: AbortSignal,
) => apiPage<TrainedExerciseDto>("/stats/exercises", { query, signal });

export const getCalendar = (month?: string) =>
  api<CalendarMonthDto>("/stats/calendar", { query: { month } });

export const listBodyWeight = (query: Partial<BodyWeightListQuery> = {}) =>
  apiPage<BodyWeightEntryDto>("/body-weight", { query });

export const getBodyWeightTrend = (query: Partial<BodyWeightTrendQuery> = {}) =>
  api<BodyWeightTrendDto>("/body-weight/trend", { query });

export const createBodyWeight = (input: BodyWeightCreateInput) =>
  api<BodyWeightEntryDto>("/body-weight", { method: "POST", body: input });

export const updateBodyWeight = (id: string, input: BodyWeightUpdateInput) =>
  api<BodyWeightEntryDto>(`/body-weight/${id}`, { method: "PATCH", body: input });

export const deleteBodyWeight = (id: string) =>
  api<undefined>(`/body-weight/${id}`, { method: "DELETE" });
