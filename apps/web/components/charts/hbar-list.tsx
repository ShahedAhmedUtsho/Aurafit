import { niceTicks } from "./scale";

export interface HBarRow {
  key: string;
  label: string;
  value: number;
  /** Shown as the value text, e.g. "6.5 sets". */
  valueText: string;
  /** Extra detail for screen readers and the hover title. */
  detail?: string;
}

/**
 * A ranked list of horizontal bars with the value written at the end, so no
 * tooltip is needed to read it. Zero rows keep an empty track: gaps stay visible.
 */
export function HBarList({
  rows,
  label,
  color = "var(--chart-1)",
}: {
  rows: HBarRow[];
  label: string;
  color?: string;
}) {
  const max = niceTicks(0, Math.max(...rows.map((r) => r.value), 0)).at(-1) || 1;
  return (
    <ul aria-label={label} className="grid gap-2.5">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[8rem_1fr_auto]"
          title={r.detail}
        >
          <span className="truncate text-muted-foreground">{r.label}</span>
          <span className="h-3 overflow-hidden rounded-r-[4px] bg-muted" aria-hidden="true">
            <span
              className="block h-full rounded-r-[4px]"
              style={{ width: `${(r.value / max) * 100}%`, background: color }}
            />
          </span>
          <span className="min-w-14 text-right font-medium tabular-nums">
            {r.valueText}
            {r.detail ? <span className="sr-only"> ({r.detail})</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
