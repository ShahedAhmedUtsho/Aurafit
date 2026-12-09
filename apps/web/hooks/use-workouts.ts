"use client";

import type { SetUpdateInput, WorkoutUpdateInput } from "@aurafit/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys, scopedKey } from "@/lib/api/keys";
import {
  deleteSet,
  deleteWorkout,
  getWorkout,
  listWorkouts,
  updateSet,
  updateWorkout,
} from "@/lib/api/workouts";
import { useViewAsUserId } from "@/lib/view-as";

/** Finished workouts, newest first, a page at a time. */
export function useWorkoutHistory(pageSize = 20) {
  const as = useViewAsUserId();
  const query = { limit: pageSize };
  return useInfiniteQuery({
    queryKey: scopedKey(queryKeys.workouts(query), as),
    queryFn: ({ pageParam }) => listWorkouts({ ...query, page: pageParam }, as),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });
}

/** The most recent finished workout (or null). */
export function useLatestWorkout() {
  return useQuery({
    queryKey: queryKeys.workouts({ limit: 1 }),
    queryFn: async () => (await listWorkouts({ limit: 1 })).items[0] ?? null,
  });
}

export function useWorkout(id: string) {
  const as = useViewAsUserId();
  return useQuery({
    queryKey: scopedKey(queryKeys.workout(id), as),
    queryFn: () => getWorkout(id, as),
  });
}

/** History, stats and records all depend on past workouts. */
function useInvalidateHistory() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["workouts"] }),
      qc.invalidateQueries({ queryKey: queryKeys.stats }),
    ]);
}

export function useUpdateWorkout(id: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidateHistory();
  return useMutation({
    mutationFn: (input: WorkoutUpdateInput) => updateWorkout(id, input),
    onSuccess: (workout) => {
      qc.setQueryData(queryKeys.workout(id), workout);
      void invalidate();
    },
  });
}

export function useDeleteWorkout() {
  const qc = useQueryClient();
  const invalidate = useInvalidateHistory();
  return useMutation({
    mutationFn: (id: string) => deleteWorkout(id),
    onSuccess: (_r, id) => {
      qc.removeQueries({ queryKey: queryKeys.workout(id) });
      void invalidate();
    },
  });
}

export function useEditPastSet(workoutId: string) {
  const invalidate = useInvalidateHistory();
  return useMutation({
    mutationFn: (v: { weId: string; setId: string; input: SetUpdateInput }) =>
      updateSet(workoutId, v.weId, v.setId, v.input),
    onSuccess: () => invalidate(),
  });
}

export function useDeletePastSet(workoutId: string) {
  const invalidate = useInvalidateHistory();
  return useMutation({
    mutationFn: (v: { weId: string; setId: string }) => deleteSet(workoutId, v.weId, v.setId),
    onSuccess: () => invalidate(),
  });
}
