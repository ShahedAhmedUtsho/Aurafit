"use client";

import type { PointerEvent } from "react";
import { ChartTooltip, LiveText, useActivePoint } from "./chart-interaction";
import { linear, longDate, niceTicks, shortDate, topRoundedBar } from "./scale";
import { useChartWidth } from "./use-chart-size";

export interface BarDatum {
  key: string;
  /** YYYY-MM-DD */
  date: string;
  value: number;
}

const M = { top: 12, right: 8, bottom: 28, left: 52 };

/** One bar per session, from a zero baseline. Hover or focus a bar for its value. */
export function BarChart({
  data,
  label,
  seriesLabel,
  formatValue,
  color = "var(--chart-1)",
  height = 200,
  integer = false,
}: {
  data: BarDatum[];
  label: string;
  /** Name of the measure in the tooltip, e.g. "Volume". */
  seriesLabel: string;
  formatValue: (value: number) => string;
  color?: string;
  height?: number;
  /** Whole-number values (counts): axis ticks are whole numbers too. */
  integer?: boolean;
}) {
  const { ref, width } = useChartWidth<HTMLDivElement>();
  const { active, setActive, focusProps } = useActivePoint(data.length);

  const ticks = niceTicks(0, Math.max(...data.map((d) => d.value), 0), 4, integer ? 1 : 0);
  const plotW = Math.max(0, width - M.left - M.right);
  const plotH = height - M.top - M.bottom;
  const y = linear([0, ticks.at(-1)!], [M.top + plotH, M.top]);
  const band = data.length ? plotW / data.length : plotW;
  const barW = Math.max(1, Math.min(24, band - 2));
  const center = (i: number) => M.left + band * i + band / 2;

  const labelIdx =
    data.length <= 1 ? [0] : [...new Set([0, Math.round((data.length - 1) / 2), data.length - 1])];

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const i = Math.floor((px - M.left) / band);
    setActive(i >= 0 && i < data.length ? i : null);
  };

  const current = active !== null ? data[active] : undefined;

  return (
    <div
      ref={ref}
      className="relative rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      style={{ height }}
      role="group"
      aria-label={`${label}. Use the left and right arrow keys to read each bar.`}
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
          {data.map((d, i) => {
            const h = y(0) - y(d.value);
            return (
              <path
                key={d.key}
                d={topRoundedBar(center(i) - barW / 2, y(d.value), barW, h)}
                fill={color}
                opacity={active === null || active === i ? 1 : 0.55}
              />
            );
          })}
          {labelIdx.map((i, n) => (
            <text
              key={i}
              x={center(i)}
              y={height - 8}
              textAnchor={
                labelIdx.length === 1
                  ? "middle"
                  : n === 0
                    ? "start"
                    : n === labelIdx.length - 1
                      ? "end"
                      : "middle"
              }
              className="fill-muted-foreground text-[11px]"
            >
              {shortDate(data[i]!.date)}
            </text>
          ))}
        </svg>
      ) : null}
      {current ? (
        <ChartTooltip
          x={center(active!)}
          width={width}
          title={longDate(current.date)}
          rows={[
            {
              key: current.key,
              label: seriesLabel,
              value: formatValue(current.value),
              color,
              marker: "bar",
            },
          ]}
        />
      ) : null}
      <LiveText>
        {current ? `${longDate(current.date)}: ${seriesLabel} ${formatValue(current.value)}` : ""}
      </LiveText>
    </div>
  );
}
