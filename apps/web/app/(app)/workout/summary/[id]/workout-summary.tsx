"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleCheck, Clock, Dumbbell, Layers, SearchX, Trophy } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { ApiError } from "@/lib/api/client";
import { queryKeys } from "@/lib/api/keys";
import { getWorkout } from "@/lib/api/workouts";
import { displayWeight, unitLabel } from "@/lib/units";
import { formatDuration, formatSet, PR_LABELS } from "@/lib/workout/format";

/** After "Finish": what was done, and every record broken. Survives a reload. */
export function WorkoutSummary({ id }: { id: string }) {
  const workout = useQuery({ queryKey: queryKeys.workout(id), queryFn: () => getWorkout(id) });
  const me = useMe();

  if (workout.isError && workout.error instanceof ApiError && workout.error.status === 404) {
    return (
      <EmptyState
        icon={SearchX}
        title="Workout not found"
        description="It may have been deleted."
        action={
          <Button asChild>
            <Link href="/home">Go home</Link>
          </Button>
        }
      />
    );
  }
  const error = workout.error ?? me.error;
  if (error) return <ErrorState message={error.message} onRetry={() => workout.refetch()} />;
  if (!workout.data || !me.data)
    return (
      <div className="grid gap-4" aria-busy="true">
        <span className="sr-only">Loading summary</span>
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
      </div>
    );

  const w = workout.data;
  const unit = me.data.settings.unit;
  const s = w.summary;
  const records = w.exercises.flatMap((e) =>
    e.sets
      .filter((set) => set.personalRecords.length > 0)
      .map((set) => ({ exercise: e.exercise, set })),
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-col items-center gap-2 pt-2 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-success/10">
          <CircleCheck className="size-8 text-success" aria-hidden="true" />
        </span>
        <h1 className="text-2xl font-bold">Workout saved</h1>
        <p className="text-muted-foreground">
          {w.name} ·{" "}
          {new Date(w.startedAt).toLocaleDateString([], {
            weekday: "long",
            month: "short",
            day: "numeric",
          })}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          icon={<Clock />}
          label="Duration"
          value={s.durationSeconds ? formatDuration(s.durationSeconds) : "–"}
        />
        <Stat
          icon={<Dumbbell />}
          label="Volume"
          value={`${displayWeight(s.totalVolumeKg, unit).toLocaleString()} ${unitLabel(unit)}`}
        />
        <Stat
          icon={<Layers />}
          label="Sets"
          value={`${s.setCount}${s.warmupSetCount ? ` + ${s.warmupSetCount} warm-up` : ""}`}
        />
        <Stat icon={<Trophy />} label="Records" value={String(s.personalRecordCount)} />
      </dl>

      {records.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Trophy className="size-5 text-primary" aria-hidden="true" />
              New personal records
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-3">
              {records.map(({ exercise, set }) => (
                <li key={set.id} className="flex flex-col gap-0.5 sm:flex-row sm:justify-between">
                  <span className="font-medium">
                    {exercise.name}{" "}
                    <span className="text-muted-foreground tabular-nums">
                      {formatSet(exercise.type, set, unit)}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {set.personalRecords.map((r) => PR_LABELS[r]).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Exercises</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3">
            {w.exercises.map((e) => (
              <li key={e.id}>
                <p className="font-medium">{e.exercise.name}</p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {e.sets.map((set) => formatSet(e.exercise.type, set, unit)).join(", ")}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Button asChild size="lg">
        <Link href="/home">Done</Link>
      </Button>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground [&_svg]:size-4">
        <span aria-hidden="true">{icon}</span>
        {label}
      </dt>
      <dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
