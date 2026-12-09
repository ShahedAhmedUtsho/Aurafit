"use client";

import type { BodyWeightCreateInput, ExerciseStatsQuery, StatsRange } from "@aurafit/shared";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { queryKeys } from "@/lib/api/keys";
import {
  createBodyWeight,
  deleteBodyWeight,
  getBodyWeightTrend,
  getCalendar,
  getExerciseStats,
  getMuscleVolume,
  getOverview,
  listBodyWeight,
  listTrainedExercises,
  updateBodyWeight,
} from "@/lib/api/stats";
import { ApiError } from "@/lib/api/client";

/** The ranges the screens offer (custom ranges are API-only for now). */
export type PresetRange = Exclude<StatsRange, "custom">;

export const RANGE_OPTIONS: { value: PresetRange; label: string }[] = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "3m", label: "3 months" },
  { value: "year", label: "This year" },
];

export function useOverview(range: PresetRange) {
  return useQuery({
    queryKey: queryKeys.overview({ range }),
    queryFn: () => getOverview({ range }),
    placeholderData: keepPreviousData,
  });
}

/** weekStart: any date in the week (YYYY-MM-DD); undefined = this week. */
export function useMuscleVolume(weekStart?: string) {
  return useQuery({
    queryKey: queryKeys.muscleVolume(weekStart),
    queryFn: () => getMuscleVolume(weekStart),
    placeholderData: keepPreviousData,
  });
}

/** month: YYYY-MM; undefined = this month. */
export function useCalendar(month?: string) {
  return useQuery({
    queryKey: queryKeys.calendar(month),
    queryFn: () => getCalendar(month),
    placeholderData: keepPreviousData,
  });
}

/** Several months at once (a week can span two). */
export function useCalendars(months: string[]) {
  return useQueries({
    queries: months.map((month) => ({
      queryKey: queryKeys.calendar(month),
      queryFn: () => getCalendar(month),
    })),
  });
}

export function useExerciseStats(id: string, query: Partial<ExerciseStatsQuery>) {
  return useQuery({
    queryKey: queryKeys.exerciseStats(id, query),
    queryFn: () => getExerciseStats(id, query),
    placeholderData: keepPreviousData,
  });
}

export function useTrainedExercises(search: string) {
  const query = { search: search.trim() || undefined, limit: 20 };
  return useInfiniteQuery({
    queryKey: [...queryKeys.stats, "trained", query],
    queryFn: ({ pageParam, signal }) => listTrainedExercises({ ...query, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}

// ─── Body weight ─────────────────────────────────────────────────────────────

export function useBodyWeightTrend(range: PresetRange) {
  return useQuery({
    queryKey: queryKeys.bodyWeightTrend({ range }),
    queryFn: () => getBodyWeightTrend({ range }),
    placeholderData: keepPreviousData,
  });
}

export function useBodyWeightEntries() {
  return useInfiniteQuery({
    queryKey: queryKeys.bodyWeightList({ limit: 20 }),
    queryFn: ({ pageParam }) => listBodyWeight({ page: pageParam, limit: 20 }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });
}

function useInvalidateBodyWeight() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: queryKeys.bodyWeight });
}

/**
 * One entry per day: logging a day that already has one updates it instead.
 * Resolves to "created" or "updated" so the screen can say which.
 */
export function useLogBodyWeight() {
  const invalidate = useInvalidateBodyWeight();
  return useMutation({
    mutationFn: async (input: BodyWeightCreateInput): Promise<"created" | "updated"> => {
      try {
        await createBodyWeight(input);
        return "created";
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 409)) throw err;
        const existing = await listBodyWeight({ from: input.date, to: input.date, limit: 1 });
        const entry = existing.items[0];
        if (!entry) throw err;
        await updateBodyWeight(entry.id, { weightKg: input.weightKg });
        return "updated";
      }
    },
    onSuccess: invalidate,
  });
}

export function useDeleteBodyWeight() {
  const invalidate = useInvalidateBodyWeight();
  return useMutation({ mutationFn: deleteBodyWeight, onSuccess: invalidate });
}
