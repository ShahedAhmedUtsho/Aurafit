"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActiveWorkout } from "@/hooks/use-active-workout";
import { useNow } from "@/hooks/use-now";
import { formatClock } from "@/lib/workout/format";

/** "Workout in progress" on every page except the workout itself. */
export function ResumeBanner() {
  const pathname = usePathname();
  const active = useActiveWorkout();
  const now = useNow();
  const workout = active.data;
  if (!workout || pathname.startsWith("/workout")) return null;

  const elapsed = now ? (now - new Date(workout.startedAt).getTime()) / 1000 : 0;
  return (
    <Link
      href="/workout"
      className="mb-6 flex min-h-14 items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 outline-none transition-colors hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="relative flex size-2.5 shrink-0" aria-hidden="true">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{workout.name} in progress</span>
        <span className="block text-xs text-muted-foreground tabular-nums">
          {now ? formatClock(elapsed) : " "}
        </span>
      </span>
      <span className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground">
        <Play className="size-4" aria-hidden="true" />
        Resume workout
      </span>
    </Link>
  );
}
