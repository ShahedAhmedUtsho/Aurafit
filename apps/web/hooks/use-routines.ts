"use client";

import type { RoutineCreateInput, RoutineExerciseInput, RoutineUpdateInput } from "@aurafit/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { queryKeys } from "@/lib/api/keys";
import {
  archiveRoutine,
  copyTemplate,
  createRoutine,
  duplicateRoutine,
  getRoutine,
  listRoutines,
  listTemplates,
  replaceRoutineExercises,
  restoreRoutine,
  updateRoutine,
} from "@/lib/api/routines";
import { startWorkout } from "@/lib/api/workouts";

const PAGE_SIZE = 50;

const nextPage = (last: { meta: { page: number; totalPages: number } }) =>
  last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined;

export function useRoutineList(includeArchived: boolean) {
  const query = { includeArchived, limit: PAGE_SIZE };
  return useInfiniteQuery({
    queryKey: queryKeys.routines(query),
    queryFn: ({ pageParam }) => listRoutines({ ...query, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });
}

export function useTemplates() {
  return useInfiniteQuery({
    queryKey: queryKeys.templates,
    queryFn: ({ pageParam }) => listTemplates({ page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    staleTime: 5 * 60 * 1000,
  });
}

export function useRoutine(id: string) {
  return useQuery({ queryKey: queryKeys.routine(id), queryFn: () => getRoutine(id) });
}

function useInvalidateRoutines() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["routines"] }),
      queryClient.invalidateQueries({ queryKey: ["routine"] }),
    ]);
}

export function useCreateRoutine() {
  const invalidate = useInvalidateRoutines();
  return useMutation({
    mutationFn: (input: RoutineCreateInput) => createRoutine(input),
    onSuccess: invalidate,
  });
}

/** Saves only what changed: details with PATCH, the exercise list with PUT. */
export function useSaveRoutine(id: string) {
  const invalidate = useInvalidateRoutines();
  return useMutation({
    mutationFn: async ({
      details,
      exercises,
    }: {
      details?: RoutineUpdateInput;
      exercises?: RoutineExerciseInput[];
    }) => {
      if (details) await updateRoutine(id, details);
      if (exercises) await replaceRoutineExercises(id, exercises);
    },
    // Even a half-finished save changed something on the server.
    onSettled: invalidate,
  });
}

export function useDuplicateRoutine() {
  const invalidate = useInvalidateRoutines();
  return useMutation({ mutationFn: duplicateRoutine, onSuccess: invalidate });
}

export function useArchiveRoutine() {
  const invalidate = useInvalidateRoutines();
  return useMutation({ mutationFn: archiveRoutine, onSuccess: invalidate });
}

export function useRestoreRoutine() {
  const invalidate = useInvalidateRoutines();
  return useMutation({ mutationFn: restoreRoutine, onSuccess: invalidate });
}

export function useCopyTemplate() {
  const invalidate = useInvalidateRoutines();
  return useMutation({ mutationFn: copyTemplate, onSuccess: invalidate });
}

/**
 * Starts a workout from a routine and opens the workout screen. If a workout
 * is already in progress, the API returns that one instead; say so.
 */
export function useStartRoutine() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (routine: { id: string; name: string }) => startWorkout({ routineId: routine.id }),
    onSuccess: (workout, routine) => {
      queryClient.setQueryData(queryKeys.activeWorkout, workout);
      if (workout.routineId === routine.id) toast.success(`${routine.name} started`);
      else toast.info(`You already have a workout in progress: ${workout.name}`);
      router.push("/workout");
    },
    onError: (err) => toast.error(err.message),
  });
}
