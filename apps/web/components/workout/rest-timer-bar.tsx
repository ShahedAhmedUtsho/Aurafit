"use client";

import { cn } from "cn";
import { BellRing, Plus, SkipForward, Timer } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useNow } from "@/hooks/use-now";
import { formatClock } from "@/lib/workout/format";
import { addRest, playRestOverAlert, stopRest, useRestTimer } from "@/lib/workout/rest-timer";

/** Seconds the "Rest is over" state stays up before the bar closes itself. */
const DONE_VISIBLE_MS = 6000;

/**
 * Floating rest countdown, above the tab bar on phones. Beeps and vibrates
 * at zero (where the device allows), then closes on its own.
 */
export function RestTimerBar() {
  const timer = useRestTimer();
  const now = useNow();
  const alerted = useRef<number | null>(null);

  const remaining = timer && now ? Math.ceil((timer.endsAt - now) / 1000) : null;
  const done = remaining !== null && remaining <= 0;

  useEffect(() => {
    if (!timer || !done) return;
    // Alert once per timer, and not for one that ran out long ago (e.g. on reload).
    if (alerted.current !== timer.endsAt && Date.now() - timer.endsAt < 3000) {
      alerted.current = timer.endsAt;
      playRestOverAlert();
    }
    const wait = Math.max(0, timer.endsAt + DONE_VISIBLE_MS - Date.now());
    const id = setTimeout(stopRest, wait);
    return () => clearTimeout(id);
  }, [timer, done]);

  if (!timer || remaining === null) return null;
  const progress = done ? 1 : 1 - remaining / timer.totalSeconds;

  return (
    <div
      role="timer"
      aria-label="Rest timer"
      className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 md:inset-x-auto md:right-8 md:bottom-6 md:w-96"
    >
      <div
        className={cn(
          "overflow-hidden rounded-xl border shadow-lg",
          done ? "border-success/40 bg-card" : "bg-card",
        )}
      >
        <div className="flex items-center gap-3 p-2 pl-4">
          {done ? (
            <BellRing className="size-5 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <Timer className="size-5 shrink-0 text-primary" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground truncate">
              {done ? "Rest is over" : `Rest · ${timer.label}`}
            </p>
            <p className="text-2xl font-bold leading-tight tabular-nums" aria-live="off">
              {done ? "Next set" : formatClock(remaining)}
            </p>
          </div>
          {!done ? (
            <Button variant="outline" onClick={() => addRest(15)} aria-label="Add 15 seconds">
              <Plus data-icon="inline-start" aria-hidden="true" />
              15s
            </Button>
          ) : null}
          <Button variant={done ? "default" : "ghost"} onClick={stopRest}>
            {done ? (
              "OK"
            ) : (
              <>
                <SkipForward data-icon="inline-start" aria-hidden="true" />
                Skip
              </>
            )}
          </Button>
        </div>
        <div className="h-1 bg-muted" aria-hidden="true">
          <div
            className={cn(
              "h-full transition-[width] duration-1000 ease-linear",
              done ? "bg-success" : "bg-primary",
            )}
            style={{ width: `${Math.min(100, progress * 100)}%` }}
          />
        </div>
      </div>
      {/* Announced once at the end, not every second. */}
      <p className="sr-only" aria-live="assertive">
        {done ? "Rest is over. Time for the next set." : ""}
      </p>
    </div>
  );
}
