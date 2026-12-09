"use client";

import type {
  AdminExerciseListQuery,
  AdminOverviewRange,
  AdminUserListQuery,
  ExerciseUpdateInput,
} from "@aurafit/shared";
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  archiveSharedExercise,
  createSharedExercise,
  getAdminOverview,
  getAdminUser,
  listAdminUsers,
  listUserRoutines,
  listSharedExercises,
  restoreSharedExercise,
  suspendUser,
  unsuspendUser,
  updateSharedExercise,
} from "@/lib/api/admin";
import { queryKeys } from "@/lib/api/keys";

const PAGE_SIZE = 25;
const nextPage = (last: { meta: { page: number; totalPages: number } }) =>
  last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined;

export function useAdminUsers(
  filters: Pick<AdminUserListQuery, "status" | "sort" | "segment"> & { search: string },
) {
  const query = {
    search: filters.search.trim() || undefined,
    status: filters.status,
    sort: filters.sort,
    segment: filters.segment,
    limit: PAGE_SIZE,
  };
  return useInfiniteQuery({
    queryKey: queryKeys.adminUsers(query),
    queryFn: ({ pageParam, signal }) => listAdminUsers({ ...query, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    placeholderData: keepPreviousData,
  });
}

export function useSetUserSuspended() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, suspended }: { id: string; suspended: boolean }) =>
      suspended ? suspendUser(id) : unsuspendUser(id),
    // The list, the user's page and the dashboard counts all show the status.
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["admin", "users"] }),
        qc.invalidateQueries({ queryKey: ["admin", "user"] }),
        qc.invalidateQueries({ queryKey: ["admin", "overview"] }),
      ]),
  });
}

export function useAdminOverview(range: AdminOverviewRange) {
  return useQuery({
    queryKey: queryKeys.adminOverview({ range }),
    queryFn: () => getAdminOverview({ range }),
    placeholderData: keepPreviousData,
  });
}

export function useAdminUser(id: string) {
  return useQuery({ queryKey: queryKeys.adminUser(id), queryFn: () => getAdminUser(id) });
}

export function useAdminUserRoutines(id: string) {
  return useQuery({
    queryKey: queryKeys.adminUserRoutines(id),
    queryFn: () => listUserRoutines(id),
  });
}

export function useAdminExercises(
  filters: Pick<AdminExerciseListQuery, "archived"> & { search: string },
) {
  const query = {
    search: filters.search.trim() || undefined,
    archived: filters.archived,
    limit: PAGE_SIZE,
  };
  return useInfiniteQuery({
    queryKey: queryKeys.adminExercises(query),
    queryFn: ({ pageParam, signal }) => listSharedExercises({ ...query, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    placeholderData: keepPreviousData,
  });
}

/** The shared library also shows in every user's exercise lists and routines. */
function useInvalidateLibrary() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["admin", "exercises"] }),
      qc.invalidateQueries({ queryKey: ["exercises"] }),
      qc.invalidateQueries({ queryKey: ["routine"] }),
      qc.invalidateQueries({ queryKey: ["routines"] }),
    ]);
}

export function useCreateSharedExercise() {
  const invalidate = useInvalidateLibrary();
  return useMutation({ mutationFn: createSharedExercise, onSuccess: invalidate });
}

export function useUpdateSharedExercise() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ExerciseUpdateInput }) =>
      updateSharedExercise(id, input),
    onSuccess: invalidate,
  });
}

export function useArchiveSharedExercise() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      archived ? archiveSharedExercise(id) : restoreSharedExercise(id),
    onSuccess: invalidate,
  });
}
