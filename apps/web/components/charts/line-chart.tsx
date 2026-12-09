"use client";

import type { PointerEvent } from "react";
import { ChartTooltip, LiveText, Swatch, useActivePoint } from "./chart-interaction";
import { dayNumber, linear, longDate, niceTicks, shortDate } from "./scale";
import { useChartWidth } from "./use-chart-size";

export interface LinePoint {
  /** YYYY-MM-DD */
  date: string;
  value: number;
}

export interface LineSeries {
  key: string;
  label: string;
  /** A CSS color, e.g. "var(--chart-1)". */
  color: string;
  points: LinePoint[];
  /** "dots": markers only (raw entries under a trend line). */
  style?: "line" | "dots";
}

const M = { top: 12, right: 16, bottom: 28, left: 52 };

/**
 * Values over time, one shared y axis. Hover or focus + arrow keys show a
 * crosshair and tooltip; a legend appears only with two or more series.
 */
export function LineChart({
  series,
  label,
  formatValue,
  height = 220,
}: {
  series: LineSeries[];
  /** What the chart shows, for screen readers. */
  label: string;
  formatValue: (value: number) => string;
  height?: number;
}) {
  const { ref, width } = useChartWidth<HTMLDivElement>();
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort();
  const { active, setActive, focusProps } = useActivePoint(dates.length);

  const values = series.flatMap((s) => s.points.map((p) => p.value));
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;

  const first = dayNumber(dates[0] ?? "1970-01-01");
  const last = dayNumber(dates.at(-1) ?? "1970-01-01");
  const xDomain: [number, number] = first === last ? [first - 1, last + 1] : [first, last];
  const x = linear(xDomain, [M.left, M.left + plotW]);
  const y = linear([ticks[0]!, ticks.at(-1)!], [M.top + plotH, M.top]);
  const xOf = (date: string) => x(dayNumber(date));

  // A few date labels, evenly spread, never crowded.
  const labelCount = Math.min(dates.length, width < 420 ? 3 : 5);
  const xLabels =
    labelCount <= 1
      ? dates.slice(0, 1)
      : Array.from(
          new Set(
            Array.from(
              { length: labelCount },
              (_, i) => dates[Math.round((i * (dates.length - 1)) / (labelCount - 1))]!,
            ),
          ),
        );

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    let best = 0;
    dates.forEach((d, i) => {
      if (Math.abs(xOf(d) - px) < Math.abs(xOf(dates[best]!) - px)) best = i;
    });
    setActive(best);
  };

  const activeDate = active !== null ? dates[active] : undefined;
  const rows = activeDate
    ? series.flatMap((s) => {
        const p = s.points.find((pt) => pt.date === activeDate);
        return p
          ? [
              {
                key: s.key,
                label: s.label,
                value: formatValue(p.value),
                color: s.color,
                marker: s.style === "dots" ? ("dot" as const) : ("line" as const),
              },
            ]
          : [];
      })
    : [];
  const showMarkers = (s: LineSeries) => s.style === "dots" || s.points.length <= 40;

  return (
    <div className="grid gap-3">
      {series.length > 1 ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <Swatch color={s.color} marker={s.style === "dots" ? "dot" : "line"} />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div
        ref={ref}
        className="relative rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        style={{ height }}
        role="group"
        aria-label={`${label}. Use the left and right arrow keys to read each point.`}
        {...focusProps}
      >
        {width > 0 ? (
          <svg
            width={width}
            height={height}
            className="block touch-pan-y"
            onPointerMove={onPointerMove}
            onPointerLeave={() => setActive(null)}
            aria-hidden="true"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={M.left}
                  x2={M.left + plotW}
                  y1={y(t)}
                  y2={y(t)}
                  stroke="var(--border)"
                  strokeWidth={1}
                />
                <text
                  x={M.left - 8}
                  y={y(t)}
                  dy="0.32em"
                  textAnchor="end"
                  className="fill-muted-foreground text-[11px]"
                >
                  {formatValue(t)}
                </text>
              </g>
            ))}
            {xLabels.map((d, i) => (
              <text
                key={d}
                x={xOf(d)}
                y={height - 8}
                textAnchor={
                  xLabels.length === 1
                    ? "middle"
                    : i === 0
                      ? "start"
                      : i === xLabels.length - 1
                        ? "end"
                        : "middle"
                }
                className="fill-muted-foreground text-[11px]"
              >
                {shortDate(d)}
              </text>
            ))}

            {activeDate ? (
              <line
                x1={xOf(activeDate)}
                x2={xOf(activeDate)}
                y1={M.top}
                y2={M.top + plotH}
                stroke="var(--muted-foreground)"
                strokeOpacity={0.5}
                strokeWidth={1}
              />
            ) : null}

            {series.map((s) =>
              s.style !== "dots" && s.points.length > 1 ? (
                <polyline
                  key={s.key}
                  points={s.points.map((p) => `${xOf(p.date)},${y(p.value)}`).join(" ")}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ) : null,
            )}
            {series.map((s) =>
              s.points.map((p) => {
                const isActive = p.date === activeDate;
                if (!isActive && !showMarkers(s)) return null;
                return (
                  <circle
                    key={`${s.key}-${p.date}`}
                    cx={xOf(p.date)}
                    cy={y(p.value)}
                    r={isActive ? 5 : 4}
                    fill={s.color}
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                );
              }),
            )}
          </svg>
        ) : null}
        {activeDate && rows.length > 0 ? (
          <ChartTooltip
            x={xOf(activeDate)}
            width={width}
            title={longDate(activeDate)}
            rows={rows}
          />
        ) : null}
        <LiveText>
          {activeDate
            ? `${longDate(activeDate)}: ${rows.map((r) => `${r.label} ${r.value}`).join(", ")}`
            : ""}
        </LiveText>
      </div>
    </div>
  );
}
