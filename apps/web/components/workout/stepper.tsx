"use client";

import { Minus, Plus } from "lucide-react";
import { useId, useState } from "react";

/**
 * A number with big − and + buttons, made for thumbs between sets. Tapping
 * the number opens the numeric keyboard for typing a value directly.
 */
export function Stepper({
  label,
  value,
  onChange,
  step,
  min = 0,
  max,
  decimal = false,
  suffix,
  placeholder = "–",
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  step: number;
  min?: number;
  max: number;
  /** Allow decimals (weights). Whole numbers otherwise. */
  decimal?: boolean;
  suffix?: string;
  placeholder?: string;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null); // non-null while typing

  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const round = (n: number) => (decimal ? Math.round(n * 100) / 100 : Math.round(n));

  // Moves to the next multiple of the step: 61 + 2.5 -> 62.5, 61 − 2.5 -> 60.
  const bump = (direction: 1 | -1) => {
    if (value == null) return onChange(clamp(round(direction > 0 ? step : min)));
    const steps = (value + direction * step) / step;
    const snapped = (direction > 0 ? Math.floor(steps + 1e-9) : Math.ceil(steps - 1e-9)) * step;
    onChange(clamp(round(snapped)));
  };

  const commit = () => {
    if (text === null) return;
    const trimmed = text.trim().replace(",", ".");
    if (trimmed === "") onChange(null);
    else {
      const n = Number(trimmed);
      if (Number.isFinite(n)) onChange(clamp(round(n)));
    }
    setText(null);
  };

  const shown = text ?? (value == null ? "" : String(value));
  const atMin = value != null && value <= min;
  const atMax = value != null && value >= max;

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
        {suffix ? <span className="sr-only"> in {suffix}</span> : null}
      </label>
      <div className="flex h-14 items-stretch overflow-hidden rounded-xl border bg-card">
        <button
          type="button"
          onClick={() => bump(-1)}
          disabled={atMin || value == null}
          aria-label={`Decrease ${label.toLowerCase()} by ${step}`}
          className="flex w-12 shrink-0 items-center justify-center text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted disabled:opacity-40"
        >
          <Minus className="size-5" aria-hidden="true" />
        </button>
        <div className="relative flex min-w-0 flex-1 items-center border-x">
          <input
            id={id}
            type="text"
            inputMode={decimal ? "decimal" : "numeric"}
            enterKeyHint="done"
            autoComplete="off"
            value={shown}
            placeholder={placeholder}
            onFocus={(e) => {
              setText(value == null ? "" : String(value));
              requestAnimationFrame(() => e.target.select());
            }}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                setText(null);
                e.currentTarget.blur();
              }
            }}
            className="h-full w-full min-w-0 bg-transparent text-center text-xl font-semibold tabular-nums outline-none focus-visible:bg-muted/60"
          />
          {suffix ? (
            <span
              className="pointer-events-none absolute right-2 text-xs text-muted-foreground"
              aria-hidden="true"
            >
              {suffix}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => bump(1)}
          disabled={atMax}
          aria-label={`Increase ${label.toLowerCase()} by ${step}`}
          className="flex w-12 shrink-0 items-center justify-center text-foreground outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset active:bg-muted disabled:opacity-40"
        >
          <Plus className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
