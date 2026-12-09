"use client";

import type { Equipment, ExerciseDto } from "@aurafit/shared";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  createExercise,
  deleteExercise,
  listExercises,
  listMuscleGroups,
  updateExercise,
} from "@/lib/api/exercises";
import { queryKeys } from "@/lib/api/keys";

export interface ExerciseFilters {
  search: string;
  muscleGroupId?: string;
  equipment?: Equipment;
  scope: "all" | "shared" | "custom";
}

const PAGE_SIZE = 20;

/** Muscle groups rarely change: fetch once per session. */
export function useMuscleGroups() {
  return useQuery({
    queryKey: queryKeys.muscleGroups,
    queryFn: listMuscleGroups,
    staleTime: 60 * 60 * 1000,
  });
}

/** The exercise library, a page at a time ("Load more"). */
export function useExerciseSearch(filters: ExerciseFilters) {
  const query = {
    search: filters.search.trim() || undefined,
    muscleGroupId: filters.muscleGroupId,
    equipment: filters.equipment,
    scope: filters.scope,
    limit: PAGE_SIZE,
  };
  return useInfiniteQuery({
    queryKey: queryKeys.exercises(query),
    queryFn: ({ pageParam, signal }) => listExercises({ ...query, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    placeholderData: keepPreviousData,
  });
}

export function flattenPages(pages: { items: ExerciseDto[] }[] | undefined): ExerciseDto[] {
  return pages?.flatMap((p) => p.items) ?? [];
}

function useInvalidateExercises() {
  const queryClient = useQueryClient();
  // Routines show exercise names too, so refresh them as well.
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["exercises"] }),
      queryClient.invalidateQueries({ queryKey: ["routine"] }),
      queryClient.invalidateQueries({ queryKey: ["routines"] }),
    ]);
}

export function useCreateExercise() {
  const invalidate = useInvalidateExercises();
  return useMutation({ mutationFn: createExercise, onSuccess: invalidate });
}

export function useUpdateExercise() {
  const invalidate = useInvalidateExercises();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Parameters<typeof updateExercise>[1] }) =>
      updateExercise(id, input),
    onSuccess: invalidate,
  });
}

export function useDeleteExercise() {
  const invalidate = useInvalidateExercises();
  return useMutation({ mutationFn: deleteExercise, onSuccess: invalidate });
}
