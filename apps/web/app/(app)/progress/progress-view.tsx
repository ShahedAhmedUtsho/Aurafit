"use client";

import { cn } from "cn";
import {
  ChartLine,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  History,
  Layers,
  Scale,
  Search,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ChartEmpty } from "@/components/charts/chart-card";
import { shortDate } from "@/components/charts/scale";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { RangeChips } from "@/components/range-chips";
import { StatTile } from "@/components/stat-tile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useMe } from "@/hooks/use-me";
import {
  RANGE_OPTIONS,
  useOverview,
  useTrainedExercises,
  type PresetRange,
} from "@/hooks/use-stats";
import { formatDuration, formatVolume, PR_LABELS, recordValue } from "@/lib/workout/format";
import { useViewAs } from "@/lib/view-as";

export function ProgressView() {
  const view = useViewAs();
  return (
    <div className="grid gap-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <LinkCard
          href={view.href("/progress/body-weight")}
          icon={<Scale />}
          title="Body weight"
          text="Log your weight and see the trend."
        />
        <LinkCard
          href={view.href("/history")}
          icon={<History />}
          title="History"
          text="Every finished workout, as a list or calendar."
        />
      </div>
      <PeriodSummary />
      <TrainedExercises />
    </div>
  );
}

function LinkCard({
  href,
  icon,
  title,
  text,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center gap-3 rounded-xl border bg-card p-4 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&_svg]:size-5"
        aria-hidden="true"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted-foreground">{text}</span>
      </span>
      <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}

function PeriodSummary() {
  const view = useViewAs();
  const [range, setRange] = useState<PresetRange>("month");
  const overview = useOverview(range);
  const me = useMe();

  return (
    <section aria-labelledby="period-title" className="grid gap-3">
      <h2 id="period-title" className="text-lg font-semibold">
        Summary
      </h2>
      <RangeChips label="Period" options={RANGE_OPTIONS} value={range} onChange={setRange} />
      {overview.isError ? (
        <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />
      ) : !overview.data || !me.data ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        <div
          className={cn(
            "grid gap-4 transition-opacity",
            overview.isPlaceholderData && "opacity-60",
          )}
        >
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatTile
              icon={<Dumbbell />}
              label="Workouts"
              value={String(overview.data.workoutCount)}
            />
            <StatTile icon={<Layers />} label="Sets" value={String(overview.data.setCount)} />
            <StatTile
              icon={<Flame />}
              label="Volume"
              value={formatVolume(overview.data.totalVolumeKg, me.data.settings.unit)}
            />
            <StatTile
              icon={<Clock />}
              label="Time trained"
              value={
                overview.data.totalDurationSeconds
                  ? formatDuration(overview.data.totalDurationSeconds)
                  : "0 min"
              }
            />
          </dl>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Trophy className="size-5 text-primary" aria-hidden="true" />
                Records in this period
              </CardTitle>
            </CardHeader>
            <CardContent>
              {overview.data.recentPersonalRecords.length === 0 ? (
                <ChartEmpty>No records broken in this period.</ChartEmpty>
              ) : (
                <ul className="grid gap-1">
                  {overview.data.recentPersonalRecords.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={view.href(`/progress/exercises/${r.exerciseId}`)}
                        className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{r.exerciseName}</span>
                          <span className="block text-sm text-muted-foreground">
                            {PR_LABELS[r.type]} · {shortDate(r.achievedAt.slice(0, 10))}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold">
                          {recordValue(r, me.data.settings.unit)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </section>
  );
}

function TrainedExercises() {
  const view = useViewAs();
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search);
  const list = useTrainedExercises(debounced);

  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  const total = list.data?.pages[0]?.meta.total ?? 0;
  const nothingLogged = !debounced.trim() && list.data && total === 0;

  return (
    <section aria-labelledby="exercises-title" className="grid gap-3">
      <h2 id="exercises-title" className="text-lg font-semibold">
        Exercise progress
      </h2>
      {nothingLogged ? (
        <EmptyState
          icon={ChartLine}
          title="No exercise progress yet"
          description="Finish a workout and each exercise you logged gets its own charts: estimated 1RM, top weight, volume and records."
          action={
            view.readOnly ? undefined : (
              <Button asChild>
                <Link href="/workout">Start a workout</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search your exercises"
              placeholder="Search your exercises"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {list.isError ? (
            <ErrorState message={list.error.message} onRetry={() => list.refetch()} />
          ) : !list.data ? (
            <div className="grid gap-2">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              None of your logged exercises match “{debounced}”.
            </p>
          ) : (
            <ul className={cn("grid gap-2", list.isPlaceholderData && "opacity-60")}>
              {items.map((e) => (
                <li key={e.exerciseId}>
                  <Link
                    href={view.href(`/progress/exercises/${e.exerciseId}`)}
                    className="flex min-h-16 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{e.name}</span>
                      <span className="block text-sm text-muted-foreground">
                        {e.sessionCount} {e.sessionCount === 1 ? "session" : "sessions"} · last{" "}
                        {shortDate(e.lastPerformedAt.slice(0, 10))}
                      </span>
                    </span>
                    <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {list.hasNextPage ? (
            <Button
              variant="outline"
              className="w-full sm:w-fit sm:justify-self-center"
              disabled={list.isFetchingNextPage}
              onClick={() => list.fetchNextPage()}
            >
              {list.isFetchingNextPage ? "Loading…" : "Load more"}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
