"use client";

import { cn } from "cn";
import { useRef, useState, type KeyboardEvent, type Ref } from "react";

export interface ChipOption<T extends string> {
  value: T;
  label: string;
}

/**
 * A row of toggle chips where at most one is on. Tapping the active chip
 * turns it off. Scrolls sideways on narrow screens.
 *
 * Keyboard: the row is one Tab stop (a toolbar). Arrow keys, Home and End move
 * between chips; Enter or Space toggles. Long rows (muscles, equipment) would
 * otherwise take dozens of Tab presses to get past.
 */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
  allLabel = "All",
}: {
  label: string;
  options: ChipOption<T>[];
  value: T | undefined;
  onChange: (value: T | undefined) => void;
  allLabel?: string;
}) {
  const chips: { key: string; label: string; active: boolean; toggle: () => void }[] = [
    { key: "", label: allLabel, active: value === undefined, toggle: () => onChange(undefined) },
    ...options.map((o) => ({
      key: o.value,
      label: o.label,
      active: value === o.value,
      toggle: () => onChange(value === o.value ? undefined : o.value),
    })),
  ];
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  // The chip that takes Tab focus: the last one focused, else the active one.
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const activeIndex = Math.max(
    0,
    chips.findIndex((c) => c.active),
  );
  const tabIndex = focusIndex !== null && focusIndex < chips.length ? focusIndex : activeIndex;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = chips.length - 1;
    const next =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (next === null) return;
    event.preventDefault();
    setFocusIndex(next);
    refs.current[next]?.focus();
  }

  return (
    <div role="toolbar" aria-label={label} className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
      <div className="flex w-max gap-2 pb-1 md:w-auto md:flex-wrap">
        {chips.map((chip, index) => (
          <Chip
            key={chip.key}
            ref={(el) => {
              refs.current[index] = el;
            }}
            active={chip.active}
            onClick={chip.toggle}
            tabIndex={index === tabIndex ? 0 : -1}
            onFocus={() => setFocusIndex(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {chip.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

export function Chip({
  active,
  onClick,
  children,
  className,
  ref,
  tabIndex,
  onFocus,
  onKeyDown,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
  tabIndex?: number;
  onFocus?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      tabIndex={tabIndex}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      className={cn(
        "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}
