"use client";

import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { BuilderSkeleton } from "@/components/routines/builder-skeleton";
import { RoutineBuilder } from "@/components/routines/routine-builder";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/use-me";
import { useRoutine } from "@/hooks/use-routines";
import { ApiError } from "@/lib/api/client";

export function EditRoutine({ id }: { id: string }) {
  const me = useMe();
  const routine = useRoutine(id);

  if (routine.isError && routine.error instanceof ApiError && routine.error.status === 404) {
    return (
      <EmptyState
        icon={SearchX}
        title="Routine not found"
        description="It may have been removed, or the link is wrong."
        action={
          <Button asChild>
            <Link href="/routines">Back to routines</Link>
          </Button>
        }
      />
    );
  }

  const error = routine.error ?? me.error;
  if (error) {
    return (
      <ErrorState
        message={error.message}
        onRetry={() => {
          void routine.refetch();
          void me.refetch();
        }}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Edit routine"
        description={routine.data ? routine.data.name : "Change exercises, targets and order."}
      />
      {!routine.data || !me.data ? (
        <BuilderSkeleton />
      ) : (
        // Re-mount when the routine changes on the server, so the form starts fresh.
        <RoutineBuilder
          key={routine.data.updatedAt}
          routine={routine.data}
          settings={me.data.settings}
        />
      )}
    </>
  );
}
