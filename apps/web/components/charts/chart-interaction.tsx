"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * The point under the pointer or keyboard focus. Arrow keys move between
 * points, Home/End jump to the ends, Escape hides the tooltip.
 */
export function useActivePoint(count: number) {
  const [active, setActive] = useState<number | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));

  const onKeyDown = (e: KeyboardEvent) => {
    if (count === 0) return;
    const current = active ?? count - 1;
    const next: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: count - 1,
    };
    if (e.key in next) {
      e.preventDefault();
      setActive(clamp(next[e.key]!));
    } else if (e.key === "Escape") {
      setActive(null);
    }
  };

  return {
    active: active !== null && active < count ? active : null,
    setActive,
    focusProps: {
      tabIndex: 0,
      onKeyDown,
      onFocus: () => setActive((a) => a ?? count - 1),
      onBlur: () => setActive(null),
    },
  };
}

export interface TooltipRow {
  key: string;
  label: string;
  value: string;
  /** CSS color of the swatch (identity), never used for the text. */
  color: string;
  marker?: "line" | "dot" | "bar";
}

/** Floating tooltip, kept inside the chart. Text uses text colors only. */
export function ChartTooltip({
  x,
  width,
  title,
  rows,
}: {
  x: number;
  width: number;
  title: string;
  rows: TooltipRow[];
}) {
  const boxWidth = 176;
  const left = Math.max(0, Math.min(width - boxWidth, x - boxWidth / 2));
  return (
    <div
      className="pointer-events-none absolute top-0 z-10 rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md"
      style={{ left, width: boxWidth }}
      aria-hidden="true"
    >
      <p className="text-xs text-muted-foreground">{title}</p>
      <ul className="mt-1 grid gap-0.5">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <Swatch color={r.color} marker={r.marker} />
              <span className="truncate">{r.label}</span>
            </span>
            <span className="font-semibold">{r.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Swatch({
  color,
  marker = "line",
}: {
  color: string;
  marker?: TooltipRow["marker"];
}) {
  if (marker === "dot")
    return <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />;
  if (marker === "bar")
    return <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: color }} />;
  return <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: color }} />;
}

/** Read out the focused point for screen readers. */
export function LiveText({ children }: { children: ReactNode }) {
  return (
    <p className="sr-only" aria-live="polite">
      {children}
    </p>
  );
}
