"use client";

import type { AdminSecurityEventDto, AdminUserDetailDto } from "@aurafit/shared";
import {
  CalendarCheck,
  CalendarClock,
  Dumbbell,
  ListChecks,
  Scale,
  ShieldCheck,
  Trophy,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { SegmentBadge, SEGMENT_HINTS } from "@/components/admin/segment-badge";
import { ProgressView } from "@/app/(app)/progress/progress-view";
import { ErrorState } from "@/components/error-state";
import { StatTile } from "@/components/stat-tile";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminUser, useAdminUserRoutines, useSetUserSuspended } from "@/hooks/use-admin";
import { useMe } from "@/hooks/use-me";
import { timeAgo } from "@/lib/dates";

const EVENT_LABELS: Record<string, string> = {
  LOGIN: "Logged in",
  LOGIN_FAILED: "Failed login",
  PASSWORD_CHANGED: "Password changed",
  ACCOUNT_DELETED: "Account deleted",
  ROLE_CHANGED: "Role changed",
  ACCOUNT_SUSPENDED: "Suspended",
  ACCOUNT_UNSUSPENDED: "Reactivated",
  ADMIN_VIEWED_USER: "Viewed by an admin",
};

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
const date = (iso: string) => new Date(iso).toLocaleDateString([], { dateStyle: "medium" });

/** One user at a glance: profile, how they train, their routines, security log, progress. */
export function AdminUserOverview({ userId }: { userId: string }) {
  const detail = useAdminUser(userId);

  if (detail.isError) {
    // The shell above already explains a missing user.
    return <ErrorState message={detail.error.message} onRetry={() => detail.refetch()} />;
  }
  if (!detail.data) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <Skeleton className="h-32 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    );
  }
  const d = detail.data;

  return (
    <div className="grid gap-8">
      <Profile detail={d} />
      <Activity detail={d} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Routines userId={userId} />
        <SecurityLog events={d.recentEvents} />
      </div>
      <section aria-labelledby="user-progress" className="grid gap-4">
        <h2 id="user-progress" className="text-xl font-semibold">
          Progress
        </h2>
        <ProgressView />
      </section>
    </div>
  );
}

function Profile({ detail }: { detail: AdminUserDetailDto }) {
  const u = detail.user;
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold break-words md:text-3xl">{u.name}</h1>
        <p className="mt-1 break-all text-muted-foreground">{u.email}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <SegmentBadge segment={u.segment} />
          {u.role === "ADMIN" ? <Badge>Admin</Badge> : null}
          {u.status === "SUSPENDED" ? <Badge variant="destructive">Suspended</Badge> : null}
          {u.emailVerified ? null : <Badge variant="outline">Unverified email</Badge>}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Joined {date(u.createdAt)} ·{" "}
          {u.lastLoginAt ? `last login ${timeAgo(u.lastLoginAt)}` : "never logged in"}
          {detail.settings
            ? ` · ${detail.settings.unit === "KG" ? "kg" : "lb"} · ${detail.settings.timezone}`
            : ""}
        </p>
      </div>
      <SuspendButton detail={detail} />
    </div>
  );
}

function SuspendButton({ detail }: { detail: AdminUserDetailDto }) {
  const me = useMe();
  const setSuspended = useSetUserSuspended();
  const [open, setOpen] = useState(false);
  const u = detail.user;
  if (u.role === "ADMIN" || u.id === me.data?.user.id) return null;
  const suspending = u.status === "ACTIVE";

  return (
    <>
      <Button variant={suspending ? "outline" : "default"} onClick={() => setOpen(true)}>
        {suspending ? "Suspend" : "Reactivate"}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {suspending ? `Suspend ${u.name}?` : `Reactivate ${u.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {suspending
                ? "They are logged out on every device and can't log in until reactivated. Their data is kept. This is recorded in the security log."
                : "They can log in again with their password. This is recorded in the security log."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant={suspending ? "destructive" : "default"}
              disabled={setSuspended.isPending}
              onClick={() =>
                setSuspended.mutate(
                  { id: u.id, suspended: suspending },
                  {
                    onSuccess: (next) => {
                      toast.success(
                        next.status === "SUSPENDED"
                          ? `${next.name} is suspended`
                          : `${next.name} is active again`,
                      );
                      setOpen(false);
                    },
                    onError: (err) => toast.error(err.message),
                  },
                )
              }
            >
              {setSuspended.isPending ? "Saving…" : suspending ? "Suspend" : "Reactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Activity({ detail }: { detail: AdminUserDetailDto }) {
  const u = detail.user;
  const c = detail.counts;
  return (
    <section aria-labelledby="user-activity" className="grid gap-3">
      <div>
        <h2 id="user-activity" className="text-xl font-semibold">
          Activity
        </h2>
        <p className="text-sm text-muted-foreground">{SEGMENT_HINTS[u.segment]}.</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          icon={<Dumbbell />}
          label="Workouts"
          value={String(u.workoutCount)}
          hint={
            detail.activity.firstWorkoutAt
              ? `since ${date(detail.activity.firstWorkoutAt)}`
              : "none finished yet"
          }
        />
        <StatTile
          icon={<CalendarClock />}
          label="Last 30 days"
          value={String(u.workoutsLast30Days)}
          hint={u.lastWorkoutAt ? `last ${timeAgo(u.lastWorkoutAt)}` : "no workout yet"}
        />
        <StatTile
          icon={<CalendarCheck />}
          label="Active weeks"
          value={`${detail.activity.activeWeeksLast4} of 4`}
          hint="this week and the 3 before"
        />
        <StatTile icon={<Trophy />} label="Records" value={String(c.personalRecords)} />
        <StatTile icon={<ListChecks />} label="Routines" value={String(c.routines)} />
        <StatTile icon={<Wrench />} label="Custom exercises" value={String(c.customExercises)} />
        <StatTile icon={<Scale />} label="Weigh-ins" value={String(c.bodyWeightEntries)} />
        <StatTile
          icon={<ShieldCheck />}
          label="Account"
          value={u.status === "ACTIVE" ? "Active" : "Suspended"}
          hint={u.emailVerified ? "email verified" : "email not verified"}
        />
      </dl>
    </section>
  );
}

function Routines({ userId }: { userId: string }) {
  const routines = useAdminUserRoutines(userId);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Routines</CardTitle>
      </CardHeader>
      <CardContent>
        {routines.isError ? (
          <ErrorState message={routines.error.message} onRetry={() => routines.refetch()} />
        ) : !routines.data ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : routines.data.items.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">No routines yet.</p>
        ) : (
          <ul className="grid gap-1">
            {routines.data.items.map((r) => (
              <li
                key={r.id}
                className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 odd:bg-muted/40"
              >
                <span className="truncate font-medium">{r.name}</span>
                <span className="shrink-0 text-sm text-muted-foreground">
                  {r.exercises.length} {r.exercises.length === 1 ? "exercise" : "exercises"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function SecurityLog({ events }: { events: AdminSecurityEventDto[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Security log</CardTitle>
        <p className="text-sm text-muted-foreground">The latest 15 events for this account.</p>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">No events yet.</p>
        ) : (
          <ul className="grid gap-1">
            {events.map((e, i) => (
              <li
                key={`${e.createdAt}-${i}`}
                className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg px-2 py-1 odd:bg-muted/40"
              >
                <span className="font-medium">
                  {EVENT_LABELS[e.type] ?? e.type}
                  {e.actorName ? (
                    <span className="font-normal text-muted-foreground"> by {e.actorName}</span>
                  ) : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  {dateTime(e.createdAt)}
                  {e.ip ? ` · ${e.ip}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
