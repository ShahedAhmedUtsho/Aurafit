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
import { queryKeys, scopedKey } from "@/lib/api/keys";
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
import { useViewAsUserId } from "@/lib/view-as";

/** The ranges the screens offer (custom ranges are API-only for now). */
export type PresetRange = Exclude<StatsRange, "custom">;

export const RANGE_OPTIONS: { value: PresetRange; label: string }[] = [
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "3m", label: "3 months" },
  { value: "year", label: "This year" },
];

export function useOverview(range: PresetRange) {
  const as = useViewAsUserId();
  return useQuery({
    queryKey: scopedKey(queryKeys.overview({ range }), as),
    queryFn: () => getOverview({ range }, as),
    placeholderData: keepPreviousData,
  });
}

/** weekStart: any date in the week (YYYY-MM-DD); undefined = this week. */
export function useMuscleVolume(weekStart?: string) {
  const as = useViewAsUserId();
  return useQuery({
    queryKey: scopedKey(queryKeys.muscleVolume(weekStart), as),
    queryFn: () => getMuscleVolume(weekStart, as),
    placeholderData: keepPreviousData,
  });
}

/** month: YYYY-MM; undefined = this month. */
export function useCalendar(month?: string) {
  const as = useViewAsUserId();
  return useQuery({
    queryKey: scopedKey(queryKeys.calendar(month), as),
    queryFn: () => getCalendar(month, as),
    placeholderData: keepPreviousData,
  });
}

/** Several months at once (a week can span two). */
export function useCalendars(months: string[]) {
  const as = useViewAsUserId();
  return useQueries({
    queries: months.map((month) => ({
      queryKey: scopedKey(queryKeys.calendar(month), as),
      queryFn: () => getCalendar(month, as),
    })),
  });
}

export function useExerciseStats(id: string, query: Partial<ExerciseStatsQuery>) {
  const as = useViewAsUserId();
  return useQuery({
    queryKey: scopedKey(queryKeys.exerciseStats(id, query), as),
    queryFn: () => getExerciseStats(id, query, as),
    placeholderData: keepPreviousData,
  });
}

export function useTrainedExercises(search: string) {
  const as = useViewAsUserId();
  const query = { search: search.trim() || undefined, limit: 20 };
  return useInfiniteQuery({
    queryKey: scopedKey([...queryKeys.stats, "trained", query], as),
    queryFn: ({ pageParam, signal }) =>
      listTrainedExercises({ ...query, page: pageParam }, signal, as),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}

// ─── Body weight ─────────────────────────────────────────────────────────────

export function useBodyWeightTrend(range: PresetRange) {
  const as = useViewAsUserId();
  return useQuery({
    queryKey: scopedKey(queryKeys.bodyWeightTrend({ range }), as),
    queryFn: () => getBodyWeightTrend({ range }, as),
    placeholderData: keepPreviousData,
  });
}

export function useBodyWeightEntries() {
  const as = useViewAsUserId();
  return useInfiniteQuery({
    queryKey: scopedKey(queryKeys.bodyWeightList({ limit: 20 }), as),
    queryFn: ({ pageParam }) => listBodyWeight({ page: pageParam, limit: 20 }, as),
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
