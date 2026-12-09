"use client";

import {
  ACTIVITY_SEGMENTS,
  type AdminOverviewDto,
  type AdminOverviewRange,
  type AdminTopUserDto,
} from "@aurafit/shared";
import { cn } from "cn";
import { Activity, ChevronRight, Dumbbell, UserPlus, Users, Weight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SEGMENT_HINTS, SEGMENT_LABELS, SegmentBadge } from "@/components/admin/segment-badge";
import { ChartCard, ChartEmpty, DataTable } from "@/components/charts/chart-card";
import { HBarList } from "@/components/charts/hbar-list";
import { BarChart } from "@/components/charts/bar-chart";
import { shortDate } from "@/components/charts/scale";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { RangeChips } from "@/components/range-chips";
import { StatTile } from "@/components/stat-tile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminOverview } from "@/hooks/use-admin";
import { useMe } from "@/hooks/use-me";
import { timeAgo } from "@/lib/dates";
import { formatVolume } from "@/lib/workout/format";

const RANGES: { value: AdminOverviewRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "90d", label: "90 days" },
];

const count = (n: number) => n.toLocaleString();

/** Activity across every user: who signs up, who trains, who trains regularly. */
export function AdminDashboard() {
  const [range, setRange] = useState<AdminOverviewRange>("30d");
  const overview = useAdminOverview(range);
  const me = useMe();
  const unit = me.data?.settings.unit ?? "KG";

  return (
    <div className="grid gap-6">
      <RangeChips label="Period" options={RANGES} value={range} onChange={setRange} />
      {overview.isError ? (
        <ErrorState message={overview.error.message} onRetry={() => overview.refetch()} />
      ) : !overview.data ? (
        <DashboardSkeleton />
      ) : (
        <div className={cn("grid gap-6", overview.isPlaceholderData && "opacity-60")}>
          <Totals data={overview.data} unit={unit} />
          <DailyActivity data={overview.data} />
          <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
            <Segments data={overview.data} />
            <TopUsers users={overview.data.topUsers} unit={unit} />
          </div>
        </div>
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

function Totals({ data, unit }: { data: AdminOverviewDto; unit: "KG" | "LB" }) {
  const { users, activity } = data;
  const share = users.total > 0 ? Math.round((activity.activeUsers / users.total) * 100) : 0;
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <StatTile
        icon={<Users />}
        label="Users"
        value={count(users.total)}
        hint={`${count(users.newInRange)} new · ${count(users.suspended)} suspended`}
      />
      <StatTile
        icon={<Activity />}
        label="Active users"
        value={count(activity.activeUsers)}
        hint={`${share}% trained in this period`}
      />
      <StatTile
        icon={<Dumbbell />}
        label="Workouts"
        value={count(activity.workouts)}
        hint={`${count(activity.sets)} sets`}
      />
      <StatTile
        icon={<Weight />}
        label="Volume"
        value={formatVolume(activity.volumeKg, unit)}
        hint="Working and drop sets"
      />
    </dl>
  );
}

function DailyActivity({ data }: { data: AdminOverviewDto }) {
  const quiet = data.daily.every((d) => d.workouts === 0 && d.signups === 0);
  return (
    <ChartCard
      title="Workouts per day"
      description={`Finished workouts, ${shortDate(data.from)} – ${shortDate(data.to)} (UTC days). The table also shows active users and sign-ups.`}
      chart={
        quiet ? (
          <ChartEmpty>No workouts or sign-ups in this period.</ChartEmpty>
        ) : (
          <BarChart
            label={`Finished workouts per day, last ${data.daily.length} days`}
            seriesLabel="Workouts"
            formatValue={(v) => count(v)}
            integer
            data={data.daily.map((d) => ({ key: d.date, date: d.date, value: d.workouts }))}
          />
        )
      }
      table={
        <DataTable
          caption="Daily activity"
          rowKey={(d) => d.date}
          rows={[...data.daily].reverse()}
          columns={[
            { key: "date", label: "Day", render: (d) => shortDate(d.date) },
            { key: "w", label: "Workouts", numeric: true, render: (d) => count(d.workouts) },
            {
              key: "a",
              label: "Active users",
              numeric: true,
              render: (d) => count(d.activeUsers),
            },
            { key: "s", label: "Sign-ups", numeric: true, render: (d) => count(d.signups) },
          ]}
        />
      }
    />
  );
}

function Segments({ data }: { data: AdminOverviewDto }) {
  const total = data.users.total;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">How regularly people train</CardTitle>
        <p className="text-sm text-muted-foreground">Every user, right now. Weeks are UTC weeks.</p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <HBarList
          label="Users by training regularity"
          rows={ACTIVITY_SEGMENTS.map((s) => ({
            key: s,
            label: SEGMENT_LABELS[s],
            value: data.segments[s],
            valueText: `${count(data.segments[s])}${
              total > 0 ? ` · ${Math.round((data.segments[s] / total) * 100)}%` : ""
            }`,
            detail: SEGMENT_HINTS[s],
          }))}
        />
        <ul className="grid gap-1 border-t pt-3">
          {ACTIVITY_SEGMENTS.map((s) => (
            <li key={s}>
              <Link
                href={`/admin?tab=users&segment=${s}`}
                className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span>
                  <span className="font-medium">{SEGMENT_LABELS[s]}</span>
                  <span className="text-muted-foreground"> · {SEGMENT_HINTS[s]}</span>
                </span>
                <ChevronRight
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function TopUsers({ users, unit }: { users: AdminTopUserDto[]; unit: "KG" | "LB" }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Most active</CardTitle>
        <p className="text-sm text-muted-foreground">
          Ranked by finished workouts in this period, then sets.
        </p>
      </CardHeader>
      <CardContent>
        {users.length === 0 ? (
          <EmptyState
            icon={UserPlus}
            title="Nobody trained in this period"
            description="Users appear here once they finish a workout."
          />
        ) : (
          <ol className="grid gap-2">
            {users.map((u, i) => (
              <li key={u.id}>
                <Link
                  href={`/admin/users/${u.id}`}
                  className="flex min-h-16 items-center gap-3 rounded-xl border px-3 py-2 outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="w-6 shrink-0 text-center text-sm font-semibold text-muted-foreground tabular-nums">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{u.name}</span>
                      <SegmentBadge segment={u.segment} />
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {count(u.workouts)} {u.workouts === 1 ? "workout" : "workouts"} ·{" "}
                      {count(u.sets)} sets · {formatVolume(u.volumeKg, unit)}
                      {u.lastWorkoutAt ? ` · last ${timeAgo(u.lastWorkoutAt)}` : ""}
                    </span>
                  </span>
                  <ChevronRight
                    className="size-5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
