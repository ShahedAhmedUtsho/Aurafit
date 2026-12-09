"use client";

import { ErrorState } from "@/components/error-state";
import { BuilderSkeleton } from "@/components/routines/builder-skeleton";
import { RoutineBuilder } from "@/components/routines/routine-builder";
import { useMe } from "@/hooks/use-me";

export function NewRoutine() {
  const me = useMe();
  if (me.isPending) return <BuilderSkeleton />;
  if (me.isError) return <ErrorState message={me.error.message} onRetry={() => me.refetch()} />;
  return <RoutineBuilder settings={me.data.settings} />;
}
