"use client";

import type { CalendarDayDto } from "@aurafit/shared";
import { cn } from "cn";
import { CalendarDays, ChevronLeft, ChevronRight, History, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMe } from "@/hooks/use-me";
import { useCalendar } from "@/hooks/use-stats";
import { useWorkoutHistory } from "@/hooks/use-workouts";
import {
  addMonths,
  daysInMonth,
  formatWorkoutDate,
  monthLabel,
  todayIn,
  weekdayIndex,
} from "@/lib/dates";
import { formatDuration, formatVolume } from "@/lib/workout/format";
import { useViewAs } from "@/lib/view-as";

type Tab = "list" | "calendar";

export function HistoryView() {
  const view = useViewAs();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab: Tab = searchParams.get("view") === "calendar" ? "calendar" : "list";

  return (
    <Tabs
      value={tab}
      onValueChange={(v) =>
        router.replace(view.href(v === "calendar" ? "/history?view=calendar" : "/history"), {
          scroll: false,
        })
      }
    >
      <TabsList className="mb-4">
        <TabsTrigger value="list" className="px-4">
          List
        </TabsTrigger>
        <TabsTrigger value="calendar" className="px-4">
          Calendar
        </TabsTrigger>
      </TabsList>
      <TabsContent value="list">
        <WorkoutList />
      </TabsContent>
      <TabsContent value="calendar">
        <MonthCalendar />
      </TabsContent>
    </Tabs>
  );
}

function NoWorkouts() {
  const { readOnly } = useViewAs();
  return (
    <EmptyState
      icon={History}
      title="No workouts yet"
      description="Every workout you finish is saved here, with its sets, volume and records."
      action={
        readOnly ? undefined : (
          <Button asChild>
            <Link href="/workout">Start a workout</Link>
          </Button>
        )
      }
    />
  );
}

function WorkoutList() {
  const view = useViewAs();
  const history = useWorkoutHistory();
  const me = useMe();

  if (history.isError) {
    return <ErrorState message={history.error.message} onRetry={() => history.refetch()} />;
  }
  if (!history.data || !me.data) {
    return (
      <div className="grid gap-3" aria-busy="true">
        <span className="sr-only">Loading workouts</span>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
    );
  }
  const workouts = history.data.pages.flatMap((p) => p.items);
  if (workouts.length === 0) return <NoWorkouts />;
  const unit = me.data.settings.unit;
  const total = history.data.pages[0]?.meta.total ?? workouts.length;

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        {total} {total === 1 ? "workout" : "workouts"}
      </p>
      <ul className="grid gap-2">
        {workouts.map((w) => (
          <li key={w.id}>
            <Link
              href={view.href(`/history/${w.id}`)}
              className="flex min-h-16 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{w.name}</span>
                <span className="block text-sm text-muted-foreground">
                  {formatWorkoutDate(w.startedAt)}
                </span>
                <span className="block text-sm text-muted-foreground">
                  {[
                    w.summary.durationSeconds ? formatDuration(w.summary.durationSeconds) : null,
                    `${w.summary.setCount} sets`,
                    w.summary.totalVolumeKg ? formatVolume(w.summary.totalVolumeKg, unit) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {w.summary.personalRecordCount > 0 ? (
                  <span className="flex items-center gap-1 text-sm font-medium text-primary">
                    <Trophy className="size-4" aria-hidden="true" />
                    {w.summary.personalRecordCount}
                    <span className="sr-only">
                      {w.summary.personalRecordCount === 1 ? " record" : " records"}
                    </span>
                  </span>
                ) : null}
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {history.hasNextPage ? (
        <Button
          variant="outline"
          className="w-full sm:w-fit sm:justify-self-center"
          disabled={history.isFetchingNextPage}
          onClick={() => history.fetchNextPage()}
        >
          {history.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  );
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function MonthCalendar() {
  const view = useViewAs();
  const me = useMe();
  const [month, setMonth] = useState<string | undefined>();
  const [selected, setSelected] = useState<string | null>(null);
  const calendar = useCalendar(month);

  if (calendar.isError) {
    return <ErrorState message={calendar.error.message} onRetry={() => calendar.refetch()} />;
  }
  if (!calendar.data || !me.data) return <Skeleton className="h-96 rounded-xl" />;

  const shown = calendar.data.month;
  const today = todayIn(me.data.settings.timezone);
  const isCurrentMonth = today.startsWith(shown);
  const byDate = new Map<string, CalendarDayDto["workouts"]>(
    calendar.data.days.map((d) => [d.date, d.workouts]),
  );
  const count = calendar.data.days.reduce((n, d) => n + d.workouts.length, 0);
  const first = `${shown}-01`;
  const blanks = weekdayIndex(first);
  const dates = Array.from(
    { length: daysInMonth(shown) },
    (_, i) => `${shown}-${String(i + 1).padStart(2, "0")}`,
  );
  const selectedWorkouts = selected ? (byDate.get(selected) ?? []) : [];

  const go = (delta: number) => {
    setMonth(addMonths(shown, delta));
    setSelected(null);
  };

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="icon" aria-label="Previous month" onClick={() => go(-1)}>
          <ChevronLeft aria-hidden="true" />
        </Button>
        <h2 className="text-lg font-semibold" aria-live="polite">
          {monthLabel(shown)}
          <span className="block text-center text-sm font-normal text-muted-foreground">
            {count} {count === 1 ? "workout" : "workouts"}
          </span>
        </h2>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next month"
          disabled={isCurrentMonth}
          onClick={() => go(1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>

      <div
        className={cn(
          "rounded-xl border bg-card p-2 transition-opacity sm:p-4",
          calendar.isPlaceholderData && "opacity-60",
        )}
      >
        <div
          className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground"
          aria-hidden="true"
        >
          {WEEKDAYS.map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
        </div>
        <ol className="grid grid-cols-7 gap-1" aria-label={`Workouts in ${monthLabel(shown)}`}>
          {Array.from({ length: blanks }, (_, i) => (
            <li key={`blank-${i}`} aria-hidden="true" />
          ))}
          {dates.map((date) => {
            const workouts = byDate.get(date) ?? [];
            const day = Number(date.slice(8));
            const done = workouts.length > 0;
            const isToday = date === today;
            return (
              <li key={date}>
                {done ? (
                  <button
                    type="button"
                    aria-pressed={selected === date}
                    aria-label={`${day} ${monthLabel(shown)}: ${workouts.length} ${
                      workouts.length === 1 ? "workout" : "workouts"
                    }`}
                    onClick={() => setSelected(selected === date ? null : date)}
                    className={cn(
                      "flex aspect-square min-h-11 w-full flex-col items-center justify-center gap-0.5 rounded-lg bg-primary/10 text-sm font-semibold text-primary outline-none hover:bg-primary/20 focus-visible:ring-3 focus-visible:ring-ring/50",
                      selected === date && "bg-primary text-primary-foreground hover:bg-primary",
                    )}
                  >
                    {day}
                    <span className="flex gap-0.5" aria-hidden="true">
                      {workouts.slice(0, 3).map((w) => (
                        <span key={w.id} className="size-1.5 rounded-full bg-current" />
                      ))}
                    </span>
                  </button>
                ) : (
                  <span
                    className={cn(
                      "flex aspect-square min-h-11 w-full items-center justify-center rounded-lg text-sm text-muted-foreground",
                      isToday && "ring-2 ring-primary/60",
                    )}
                  >
                    {day}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {count === 0 ? (
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <CalendarDays className="size-4" aria-hidden="true" />
          No workouts this month.
        </p>
      ) : selected ? (
        <ul className="grid gap-2" aria-label="Workouts on the selected day">
          {selectedWorkouts.map((w) => (
            <li key={w.id}>
              <Link
                href={view.href(`/history/${w.id}`)}
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span>
                  <span className="block font-medium">{w.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {formatWorkoutDate(w.startedAt)}
                  </span>
                </span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          Tap a highlighted day to see its workouts.
        </p>
      )}
    </div>
  );
}
