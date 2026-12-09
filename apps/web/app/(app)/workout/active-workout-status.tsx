"use client";

import { useQuery } from "@tanstack/react-query";
import { Dumbbell, ListChecks } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/api/keys";
import { getActiveWorkout } from "@/lib/api/workouts";

/**
 * Shows the workout in progress, if any. The live logging screen (sets, rest
 * timer, finish) is built in the next phase; until then this is read-only.
 */
export function ActiveWorkoutStatus() {
  const active = useQuery({ queryKey: queryKeys.activeWorkout, queryFn: getActiveWorkout });

  if (active.isPending) return <Skeleton className="h-48 rounded-xl" />;
  if (active.isError)
    return <ErrorState message={active.error.message} onRetry={() => active.refetch()} />;

  const workout = active.data;
  if (!workout)
    return (
      <EmptyState
        icon={Dumbbell}
        title="No workout in progress"
        description="Start one from a routine. It will show here with last time's numbers and today's suggestion for each exercise."
        action={
          <Button asChild>
            <Link href="/routines">
              <ListChecks data-icon="inline-start" aria-hidden="true" />
              Choose a routine
            </Link>
          </Button>
        }
      />
    );

  const started = new Date(workout.startedAt).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{workout.name}</CardTitle>
        <p className="text-sm text-muted-foreground">
          In progress · started at {started} · {workout.exercises.length}{" "}
          {workout.exercises.length === 1 ? "exercise" : "exercises"}
        </p>
      </CardHeader>
      <CardContent className="grid gap-4">
        {workout.exercises.length > 0 ? (
          <ol className="grid gap-1 text-sm">
            {workout.exercises.map((e, i) => (
              <li key={e.id} className="flex justify-between gap-3">
                <span className="truncate">
                  <span className="mr-1.5 text-muted-foreground tabular-nums">{i + 1}.</span>
                  {e.exercise.name}
                </span>
                {e.target ? (
                  <span className="shrink-0 text-muted-foreground tabular-nums">
                    {e.target.sets} ×{" "}
                    {e.target.repMin === e.target.repMax
                      ? e.target.repMin
                      : `${e.target.repMin}–${e.target.repMax}`}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : null}
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          Set logging on this screen is coming in the next update.
        </p>
      </CardContent>
    </Card>
  );
}
