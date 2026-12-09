"use client";

import type { MeData } from "@aurafit/shared";
import { useQuery } from "@tanstack/react-query";
import { getMe } from "@/lib/api/auth";
import { queryKeys } from "@/lib/api/keys";

/** The signed-in user and settings. The app layout seeds it from the server. */
export function useMe(initialData?: MeData) {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => getMe(signal),
    initialData,
  });
}
