"use client";

import type {
  ExerciseSessionPointDto,
  ExerciseStatsDto,
  ExerciseType,
  StatsRange,
} from "@aurafit/shared";
import { ArrowLeft, ChartLine, SearchX, Trophy } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BarChart } from "@/components/charts/bar-chart";
import { ChartCard, DataTable } from "@/components/charts/chart-card";
import { LineChart } from "@/components/charts/line-chart";
import { longDate, shortDate } from "@/components/charts/scale";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { RangeChips } from "@/components/range-chips";
import { StatTile } from "@/components/stat-tile";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import { useExerciseStats } from "@/hooks/use-stats";
import { ApiError } from "@/lib/api/client";
import { displayWeight, unitLabel, type WeightUnit } from "@/lib/units";
import { formatClock, formatSet, formatVolume, PR_LABELS, recordValue } from "@/lib/workout/format";
import { useViewAs } from "@/lib/view-as";

type RangeChoice = "all" | Exclude<StatsRange, "custom" | "week">;
const RANGES: { value: RangeChoice; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "year", label: "This year" },
  { value: "3m", label: "3 months" },
  { value: "month", label: "This month" },
];

export function ExerciseProgress({ id }: { id: string }) {
  const view = useViewAs();
  const [range, setRange] = useState<RangeChoice>("all");
  const stats = useExerciseStats(id, range === "all" ? {} : { range });
  const me = useMe();

  if (stats.error instanceof ApiError && stats.error.status === 404) {
    return (
      <EmptyState
        icon={SearchX}
        title="Exercise not found"
        description="It may have been deleted."
        action={
          <Button asChild>
            <Link href={view.href("/progress")}>Back to progress</Link>
          </Button>
        }
      />
    );
  }
  const error = stats.error ?? me.error;
  if (error) return <ErrorState message={error.message} onRetry={() => stats.refetch()} />;
  if (!stats.data || !me.data) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <span className="sr-only">Loading exercise progress</span>
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    );
  }

  const data = stats.data;
  const unit = me.data.settings.unit;
  const dimmed = stats.isPlaceholderData;
  const muscles = data.exercise.muscles.map((m) => m.name).join(", ");

  return (
    <div className="grid gap-6">
      <Button variant="ghost" asChild className="w-fit">
        <Link href={view.href("/progress")}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Progress
        </Link>
      </Button>
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">{data.exercise.name}</h1>
        {muscles ? <p className="mt-1 text-muted-foreground">{muscles}</p> : null}
      </div>

      <RangeChips label="Period" options={RANGES} value={range} onChange={setRange} />

      {data.series.length === 0 ? (
        <EmptyState
          icon={ChartLine}
          title={range === "all" ? "No sessions yet" : "No sessions in this period"}
          description={
            range === "all"
              ? "Log this exercise in a workout and its progress charts appear here."
              : "Pick a longer period to see older sessions."
          }
        />
      ) : (
        <>
          <Bests data={data} unit={unit} />
          <Charts data={data} unit={unit} dimmed={dimmed} />
        </>
      )}
      {data.personalRecords.length > 0 ? <RecordHistory data={data} unit={unit} /> : null}
      {data.lastSessions.length > 0 ? <LastSessions data={data} unit={unit} /> : null}
    </div>
  );
}

function Bests({ data, unit }: { data: ExerciseStatsDto; unit: WeightUnit }) {
  const tiles = data.bests.filter((b) => b.type !== "MAX_REPS_AT_WEIGHT");
  const repBests = data.bests.filter((b) => b.type === "MAX_REPS_AT_WEIGHT");
  const sessions = data.series.length;
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatTile label="Sessions" value={String(sessions)} />
      {tiles.map((b) => (
        <StatTile
          key={b.id}
          label={PR_LABELS[b.type]}
          value={recordValue(b, unit)}
          hint={shortDate(b.achievedAt.slice(0, 10))}
        />
      ))}
      {repBests.length > 0 ? (
        <StatTile
          label="Most reps"
          value={`${Math.max(...repBests.map((b) => b.value))} reps`}
          hint={`best at ${repBests.length} ${repBests.length === 1 ? "weight" : "weights"}`}
        />
      ) : null}
    </dl>
  );
}

interface ChartSpec {
  key: string;
  title: string;
  description: string;
  kind: "line" | "bar";
  value: (p: ExerciseSessionPointDto) => number | null;
  format: (v: number) => string;
}

/** Which charts make sense for each exercise type. */
function chartSpecs(type: ExerciseType, unit: WeightUnit): ChartSpec[] {
  const w = (v: number) => `${Math.round(v * 10) / 10} ${unitLabel(unit)}`;
  const big = (v: number) => `${Math.round(v).toLocaleString()} ${unitLabel(unit)}`;
  const toUnit = (kg: number | null) => (kg == null ? null : displayWeight(kg, unit));
  switch (type) {
    case "WEIGHT_REPS":
      return [
        {
          key: "e1rm",
          title: "Estimated 1RM",
          description: "Best estimate per session (Epley, sets of 1–12 reps).",
          kind: "line",
          value: (p) => toUnit(p.bestE1rmKg),
          format: w,
        },
        {
          key: "top",
          title: "Top weight",
          description: "Heaviest working set per session.",
          kind: "line",
          value: (p) => toUnit(p.topWeightKg),
          format: w,
        },
        {
          key: "volume",
          title: "Volume",
          description: "Weight × reps per session, warm-ups excluded.",
          kind: "bar",
          value: (p) => toUnit(p.volumeKg),
          format: big,
        },
      ];
    case "BODYWEIGHT_REPS":
      return [
        {
          key: "best-reps",
          title: "Best set",
          description: "Most reps in one set per session.",
          kind: "line",
          value: (p) => p.bestReps,
          format: (v) => `${Math.round(v)} reps`,
        },
        {
          key: "total-reps",
          title: "Total reps",
          description: "All working reps per session.",
          kind: "bar",
          value: (p) => p.totalReps,
          format: (v) => `${Math.round(v)} reps`,
        },
      ];
    case "DURATION":
      return [
        {
          key: "best-time",
          title: "Longest set",
          description: "Longest hold per session.",
          kind: "line",
          value: (p) => p.bestDurationSeconds,
          format: (v) => formatClock(v),
        },
        {
          key: "total-time",
          title: "Total time",
          description: "All working sets per session.",
          kind: "bar",
          value: (p) => p.totalDurationSeconds,
          format: (v) => formatClock(v),
        },
      ];
    case "DISTANCE_TIME":
      return [
        {
          key: "distance",
          title: "Distance",
          description: "Total distance per session.",
          kind: "bar",
          value: (p) => p.totalDistanceMeters,
          format: (v) => (v >= 1000 ? `${Math.round(v / 10) / 100} km` : `${Math.round(v)} m`),
        },
        {
          key: "time",
          title: "Time",
          description: "Total time per session.",
          kind: "line",
          value: (p) => p.totalDurationSeconds,
          format: (v) => formatClock(v),
        },
      ];
  }
}

function Charts({
  data,
  unit,
  dimmed,
}: {
  data: ExerciseStatsDto;
  unit: WeightUnit;
  dimmed: boolean;
}) {
  const specs = chartSpecs(data.exercise.type, unit);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {specs.map((spec, i) => {
        const points = data.series
          .map((p) => ({ p, value: spec.value(p) }))
          .filter((x): x is { p: ExerciseSessionPointDto; value: number } => x.value != null);
        const table = (
          <DataTable
            caption={`${spec.title} per session`}
            rows={[...points].reverse()}
            rowKey={(r) => r.p.workoutId}
            columns={[
              { key: "date", label: "Date", render: (r) => longDate(r.p.date) },
              {
                key: "value",
                label: spec.title,
                numeric: true,
                render: (r) => spec.format(r.value),
              },
            ]}
          />
        );
        return (
          <ChartCard
            key={spec.key}
            title={spec.title}
            description={spec.description}
            dimmed={dimmed}
            className={
              i === specs.length - 1 && specs.length % 2 === 1 ? "lg:col-span-2" : undefined
            }
            table={points.length > 0 ? table : undefined}
            chart={
              points.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No sets in this period count towards this chart.
                </p>
              ) : spec.kind === "line" ? (
                <LineChart
                  label={`${spec.title} for ${data.exercise.name}, ${points.length} sessions`}
                  formatValue={spec.format}
                  series={[
                    {
                      key: spec.key,
                      label: spec.title,
                      color: "var(--chart-1)",
                      points: points.map((x) => ({ date: x.p.date, value: x.value })),
                    },
                  ]}
                />
              ) : (
                <BarChart
                  label={`${spec.title} for ${data.exercise.name}, ${points.length} sessions`}
                  seriesLabel={spec.title}
                  formatValue={spec.format}
                  data={points.map((x) => ({ key: x.p.workoutId, date: x.p.date, value: x.value }))}
                />
              )
            }
          />
        );
      })}
    </div>
  );
}

function RecordHistory({ data, unit }: { data: ExerciseStatsDto; unit: WeightUnit }) {
  const view = useViewAs();
  const [showAll, setShowAll] = useState(false);
  const records = showAll ? data.personalRecords : data.personalRecords.slice(0, 8);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Trophy className="size-5 text-primary" aria-hidden="true" />
          Personal records
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ul className="grid gap-1">
          {records.map((r) => (
            <li key={r.id}>
              <Link
                href={view.href(`/history/${r.workoutId}`)}
                className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1.5 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="min-w-0">
                  <span className="block font-medium">{PR_LABELS[r.type]}</span>
                  <span className="block text-sm text-muted-foreground">
                    {shortDate(r.achievedAt.slice(0, 10))}
                    {r.previousValue == null ? " · first time" : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold">{recordValue(r, unit)}</span>
                  {r.previousValue != null ? (
                    <span className="block text-sm text-muted-foreground">
                      was {recordValue({ ...r, value: r.previousValue }, unit)}
                    </span>
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {data.personalRecords.length > 8 ? (
          <Button variant="outline" className="w-fit" onClick={() => setShowAll((s) => !s)}>
            {showAll ? "Show fewer" : `Show all ${data.personalRecords.length}`}
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function LastSessions({ data, unit }: { data: ExerciseStatsDto; unit: WeightUnit }) {
  const view = useViewAs();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Last sessions</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-1">
          {data.lastSessions.map((s) => {
            const volume = s.sets.reduce(
              (sum, set) =>
                set.setType === "WARMUP" ? sum : sum + (set.weightKg ?? 0) * (set.reps ?? 0),
              0,
            );
            return (
              <li key={s.workoutId}>
                <Link
                  href={view.href(`/history/${s.workoutId}`)}
                  className="grid gap-0.5 rounded-lg px-2 py-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-medium">{longDate(s.date)}</span>
                    <span className="text-sm text-muted-foreground">
                      {s.workoutName}
                      {data.exercise.type === "WEIGHT_REPS" && volume > 0
                        ? ` · ${formatVolume(volume, unit)}`
                        : ""}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {s.sets.map((set) => formatSet(data.exercise.type, set, unit)).join(", ")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
