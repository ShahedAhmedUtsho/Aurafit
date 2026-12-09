"use client";

import type { RoutineDto } from "@aurafit/shared";
import { cn } from "cn";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const SHOWN = 4;

export function routineSummary(routine: RoutineDto): string {
  const count = routine.exercises.length;
  const sets = routine.exercises.reduce((sum, e) => sum + e.targetSets, 0);
  if (count === 0) return "No exercises yet";
  return `${count} ${count === 1 ? "exercise" : "exercises"} · ${sets} sets`;
}

/** A routine at a glance: name, size, the first few exercises, and actions. */
export function RoutineCard({
  routine,
  actions,
  menu,
}: {
  routine: RoutineDto;
  actions: ReactNode;
  menu?: ReactNode;
}) {
  const archived = Boolean(routine.archivedAt);
  const extra = routine.exercises.length - SHOWN;
  return (
    <Card className={cn("gap-4", archived && "opacity-75")}>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
            <span className="break-words">{routine.name}</span>
            {archived ? <Badge variant="outline">Archived</Badge> : null}
          </CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">{routineSummary(routine)}</p>
        </div>
        {menu}
      </CardHeader>
      <CardContent className="grid gap-4">
        {routine.exercises.length > 0 ? (
          <ol className="grid gap-1 text-sm">
            {routine.exercises.slice(0, SHOWN).map((e) => (
              <li key={e.id} className="flex justify-between gap-3">
                <span className="truncate">{e.exercise.name}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {e.targetSets} × {e.repMin === e.repMax ? e.repMin : `${e.repMin}–${e.repMax}`}
                </span>
              </li>
            ))}
            {extra > 0 ? <li className="text-muted-foreground">+{extra} more</li> : null}
          </ol>
        ) : null}
        {routine.notes ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{routine.notes}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">{actions}</div>
      </CardContent>
    </Card>
  );
}

export function RoutineCardSkeleton() {
  return (
    <Card className="gap-4">
      <CardHeader>
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
      </CardHeader>
      <CardContent className="grid gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
        <Skeleton className="mt-2 h-11 w-28" />
      </CardContent>
    </Card>
  );
}
