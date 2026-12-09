"use client";

import type { RoutineDto, WorkoutListItemDto } from "@aurafit/shared";
import { cn } from "cn";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Layers,
  ListChecks,
  Play,
  Trophy,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ChartEmpty } from "@/components/charts/chart-card";
import { HBarList } from "@/components/charts/hbar-list";
import { shortDate } from "@/components/charts/scale";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { RangeChips } from "@/components/range-chips";
import { StatTile } from "@/components/stat-tile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useActiveWorkout } from "@/hooks/use-active-workout";
import { useMe } from "@/hooks/use-me";
import { useRoutineList, useStartRoutine } from "@/hooks/use-routines";
import {
  RANGE_OPTIONS,
  useCalendars,
  useMuscleVolume,
  useOverview,
  type PresetRange,
} from "@/hooks/use-stats";
import { useLatestWorkout } from "@/hooks/use-workouts";
import { addDays, todayIn } from "@/lib/dates";
import { formatDuration, formatVolume, PR_LABELS, recordValue } from "@/lib/workout/format";

export function HomeDashboard() {
  return (
    <div className="grid gap-6">
      <NextWorkoutCard />
      <ThisWeekCard />
      <div className="grid gap-6 lg:grid-cols-2">
        <MuscleSetsCard />
        <RecentRecordsCard />
      </div>
      <TotalsCard />
    </div>
  );
}

// ─── Next workout ────────────────────────────────────────────────────────────

/** The routine after the one used last time (wrapping around), else the first. */
function pickNextRoutine(routines: RoutineDto[], last: WorkoutListItemDto | null) {
  if (routines.length === 0) return null;
  const i = last?.routineId ? routines.findIndex((r) => r.id === last.routineId) : -1;
  return routines[(i + 1) % routines.length] ?? routines[0]!;
}

function NextWorkoutCard() {
  const active = useActiveWorkout();
  const routines = useRoutineList(false);
  const latest = useLatestWorkout();
  const start = useStartRoutine();

  const error = routines.error ?? latest.error ?? active.error;
  if (error) {
    return (
      <ErrorState
        message={error.message}
        onRetry={() => {
          void routines.refetch();
          void latest.refetch();
          void active.refetch();
        }}
      />
    );
  }
  if (routines.isPending || latest.isPending || active.isPending) {
    return <Skeleton className="h-36 rounded-xl" />;
  }

  if (active.data) {
    return (
      <Card className="border-primary/40">
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">In progress</p>
            <p className="text-lg font-semibold">{active.data.name}</p>
          </div>
          <Button asChild size="lg">
            <Link href="/workout">
              <Play data-icon="inline-start" aria-hidden="true" />
              Resume workout
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const list = routines.data?.pages.flatMap((p) => p.items) ?? [];
  const next = pickNextRoutine(list, latest.data ?? null);

  if (!next) {
    return (
      <EmptyState
        icon={ListChecks}
        title="Plan your first routine"
        description="A routine is a list of exercises with sets and reps. Make one, or start an empty workout and add exercises as you go."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link href="/routines/new">Create a routine</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/workout">Start empty workout</Link>
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {latest.data ? "Up next" : "Ready for your first workout?"}
          </p>
          <p className="truncate text-lg font-semibold">{next.name}</p>
          <p className="text-sm text-muted-foreground">
            {next.exercises.length} {next.exercises.length === 1 ? "exercise" : "exercises"}
            {latest.data ? ` · last workout ${shortDate(latest.data.startedAt.slice(0, 10))}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href="/workout">Other options</Link>
          </Button>
          <Button
            size="lg"
            disabled={start.isPending}
            onClick={() => start.mutate({ id: next.id, name: next.name })}
          >
            <Play data-icon="inline-start" aria-hidden="true" />
            {start.isPending ? "Starting…" : `Start ${next.name}`}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── This week ───────────────────────────────────────────────────────────────

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function ThisWeekCard() {
  const me = useMe();
  const week = useOverview("week");
  const range = week.data?.range;
  const months = range ? [...new Set([range.from.slice(0, 7), range.to.slice(0, 7)])] : [];
  const calendars = useCalendars(months);

  if (week.isError) {
    return <ErrorState message={week.error.message} onRetry={() => week.refetch()} />;
  }
  const calendarError = calendars.find((c) => c.error)?.error;
  if (calendarError) {
    return (
      <ErrorState
        message={calendarError.message}
        onRetry={() => calendars.forEach((c) => c.refetch())}
      />
    );
  }
  if (!week.data || !me.data || calendars.some((c) => !c.data)) {
    return <Skeleton className="h-40 rounded-xl" />;
  }

  const byDate = new Map(
    calendars.flatMap((c) => c.data!.days.map((d) => [d.date, d.workouts] as const)),
  );
  const today = todayIn(me.data.settings.timezone);
  const days = Array.from({ length: 7 }, (_, i) => addDays(week.data.range.from, i));
  const o = week.data;
  const streak = o.currentStreakWeeks;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg">This week</CardTitle>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Flame className="size-4 text-primary" aria-hidden="true" />
          {streak > 0
            ? `${streak}-week streak · best ${o.longestStreakWeeks}`
            : "Train this week to start a streak"}
        </p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <ol className="grid grid-cols-7 gap-0.5 sm:gap-1.5" aria-label="Days this week">
          {days.map((date, i) => {
            const workouts = byDate.get(date) ?? [];
            const done = workouts.length > 0;
            const isToday = date === today;
            const label = `${WEEKDAYS[i]}, ${shortDate(date)}: ${
              done ? workouts.map((w) => w.name).join(", ") : "no workout"
            }${isToday ? " (today)" : ""}`;
            const inner = (
              <>
                <span className="text-xs text-muted-foreground">{WEEKDAYS[i]}</span>
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full text-sm font-medium",
                    done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                    isToday && !done && "ring-2 ring-primary",
                  )}
                  aria-hidden="true"
                >
                  {done ? <Dumbbell className="size-4" /> : Number(date.slice(8))}
                </span>
              </>
            );
            return (
              <li key={date}>
                {done ? (
                  <Link
                    href={`/history/${workouts[0]!.id}`}
                    aria-label={label}
                    className="flex min-h-14 flex-col items-center gap-1 rounded-lg py-1 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div
                    aria-label={label}
                    role="img"
                    className="flex flex-col items-center gap-1 py-1"
                  >
                    {inner}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div>
            <dt className="text-xs text-muted-foreground">Workouts</dt>
            <dd className="text-lg font-semibold">{o.workoutCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sets</dt>
            <dd className="text-lg font-semibold">{o.setCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Volume</dt>
            <dd className="text-lg font-semibold">
              {formatVolume(o.totalVolumeKg, me.data.settings.unit)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

// ─── Weekly sets per muscle ──────────────────────────────────────────────────

function MuscleSetsCard() {
  const [weekStart, setWeekStart] = useState<string | undefined>();
  const volume = useMuscleVolume(weekStart);
  const me = useMe();

  if (volume.isError) {
    return <ErrorState message={volume.error.message} onRetry={() => volume.refetch()} />;
  }
  if (!volume.data || !me.data) return <Skeleton className="h-80 rounded-xl" />;

  const v = volume.data;
  const thisWeek = todayIn(me.data.settings.timezone);
  const isCurrent = thisWeek >= v.weekStart && thisWeek <= v.weekEnd;
  const total = v.muscles.reduce((sum, m) => sum + m.sets, 0);
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

  return (
    <Card>
      <CardHeader className="grid gap-1">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-lg">Sets per muscle</CardTitle>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Previous week"
              onClick={() => setWeekStart(addDays(v.weekStart, -7))}
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Next week"
              disabled={isCurrent}
              onClick={() => setWeekStart(addDays(v.weekStart, 7))}
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {isCurrent ? "This week" : `${shortDate(v.weekStart)} – ${shortDate(v.weekEnd)}`}. Primary
          muscle = 1 set, secondary = ½.
        </p>
      </CardHeader>
      <CardContent className={cn("transition-opacity", volume.isPlaceholderData && "opacity-60")}>
        {total === 0 ? (
          <ChartEmpty>
            {isCurrent
              ? "No sets yet this week. Finish a workout and your sets per muscle show up here."
              : "No sets logged this week."}
          </ChartEmpty>
        ) : (
          <HBarList
            label="Working sets per muscle group"
            rows={v.muscles.map((m) => ({
              key: m.muscleGroupId,
              label: m.name,
              value: m.sets,
              valueText: fmt(m.sets),
              detail: `${m.primarySets} primary, ${m.secondarySets} secondary`,
            }))}
          />
        )}
      </CardContent>
    </Card>
  );
}

// ─── Records ─────────────────────────────────────────────────────────────────

function RecentRecordsCard() {
  const overview = useOverview("month");
  const me = useMe();
  if (overview.isError) {
    return <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />;
  }
  if (!overview.data || !me.data) return <Skeleton className="h-80 rounded-xl" />;
  const unit = me.data.settings.unit;
  const records = overview.data.recentPersonalRecords.slice(0, 6);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Trophy className="size-5 text-primary" aria-hidden="true" />
          Records this month
        </CardTitle>
      </CardHeader>
      <CardContent>
        {records.length === 0 ? (
          <ChartEmpty>
            No new records this month yet. Beat your best weight, reps or estimated 1RM and it shows
            up here.
          </ChartEmpty>
        ) : (
          <ul className="grid gap-1">
            {records.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/progress/exercises/${r.exerciseId}`}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.exerciseName}</span>
                    <span className="block text-sm text-muted-foreground">
                      {PR_LABELS[r.type]} · {shortDate(r.achievedAt.slice(0, 10))}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">{recordValue(r, unit)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Totals with a range ─────────────────────────────────────────────────────

function TotalsCard() {
  const [range, setRange] = useState<PresetRange>("month");
  const overview = useOverview(range);
  const me = useMe();

  return (
    <section aria-labelledby="totals-title" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="totals-title" className="text-lg font-semibold">
          Totals
        </h2>
        <Link
          href="/history"
          className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          See all workouts
        </Link>
      </div>
      <RangeChips label="Period" options={RANGE_OPTIONS} value={range} onChange={setRange} />
      {overview.isError ? (
        <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />
      ) : !overview.data || !me.data ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : (
        <dl
          className={cn(
            "grid grid-cols-2 gap-3 transition-opacity md:grid-cols-4",
            overview.isPlaceholderData && "opacity-60",
          )}
        >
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
      )}
    </section>
  );
}
