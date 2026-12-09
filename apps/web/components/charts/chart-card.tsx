"use client";

import { cn } from "cn";
import { ChartLine, Table2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * A titled chart with a Chart / Table switch, so the numbers never hide
 * behind a tooltip. While new data loads the old chart stays, dimmed.
 */
export function ChartCard({
  title,
  description,
  chart,
  table,
  dimmed = false,
  className,
}: {
  title: string;
  description?: ReactNode;
  chart: ReactNode;
  /** Omit when there is no data (the chart slot shows the empty state). */
  table?: ReactNode;
  dimmed?: boolean;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const showTable = view === "table" && table;
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="grid min-w-48 flex-1 gap-1">
          <CardTitle className="text-lg">{title}</CardTitle>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {table ? (
          <div role="group" aria-label={`${title}: view`} className="flex rounded-lg border p-0.5">
            {(
              [
                ["chart", "Chart", ChartLine],
                ["table", "Table", Table2],
              ] as const
            ).map(([value, text, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={cn(
                  "inline-flex h-11 items-center gap-1.5 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:h-8",
                  view === value
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {text}
              </button>
            ))}
          </div>
        ) : null}
      </CardHeader>
      <CardContent
        className={cn("transition-opacity", dimmed && "opacity-60")}
        aria-busy={dimmed || undefined}
      >
        {showTable ? table : chart}
      </CardContent>
    </Card>
  );
}

export interface Column<T> {
  key: string;
  label: string;
  numeric?: boolean;
  render: (row: T) => ReactNode;
}

/** The table view of a chart: every value, in columns. */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
}) {
  return (
    <div className="max-h-80 overflow-auto rounded-md border">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn("px-3 py-2 font-medium", c.numeric && "text-right")}
              >
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="border-t">
              {columns.map((c) => (
                <td key={c.key} className={cn("px-3 py-2", c.numeric && "text-right tabular-nums")}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Inside a chart card when there is nothing to plot yet. */
export function ChartEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-32 items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
