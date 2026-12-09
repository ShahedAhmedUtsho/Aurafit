"use client";

import type { BodyWeightEntryDto } from "@aurafit/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Scale, Trash2 } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { ChartCard, ChartEmpty, DataTable } from "@/components/charts/chart-card";
import { LineChart } from "@/components/charts/line-chart";
import { longDate } from "@/components/charts/scale";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { RangeChips } from "@/components/range-chips";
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
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks/use-me";
import {
  useBodyWeightEntries,
  useBodyWeightTrend,
  useDeleteBodyWeight,
  useLogBodyWeight,
  type PresetRange,
} from "@/hooks/use-stats";
import { ApiError } from "@/lib/api/client";
import { todayIn } from "@/lib/dates";
import { displayWeight, toKg, unitLabel, type WeightUnit } from "@/lib/units";
import { useViewAs } from "@/lib/view-as";

const TREND_RANGES: { value: PresetRange; label: string }[] = [
  { value: "month", label: "This month" },
  { value: "3m", label: "3 months" },
  { value: "year", label: "This year" },
];

export function BodyWeightView() {
  const view = useViewAs();
  const me = useMe();
  if (me.isError) return <ErrorState message={me.error.message} onRetry={() => me.refetch()} />;
  if (!me.data) return <Skeleton className="h-96 rounded-xl" />;
  const { unit, timezone } = me.data.settings;

  return (
    <div className="grid gap-6">
      <Button variant="ghost" asChild className="w-fit">
        <Link href={view.href("/progress")}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Progress
        </Link>
      </Button>
      <div>
        <h1 className="text-2xl font-bold md:text-3xl">Body weight</h1>
        <p className="mt-1 text-muted-foreground">
          Weigh in at the same time of day; the 7-day average smooths out daily swings.
        </p>
      </div>
      {view.readOnly ? (
        <Trend unit={unit} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[20rem_1fr]">
          <EntryForm unit={unit} today={todayIn(timezone)} />
          <Trend unit={unit} />
        </div>
      )}
      <Entries unit={unit} />
    </div>
  );
}

function EntryForm({ unit, today }: { unit: WeightUnit; today: string }) {
  const id = useId();
  const log = useLogBodyWeight();
  const schema = z.object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date")
      .refine((d) => d <= today, "The date can't be in the future"),
    weight: z
      .string()
      .trim()
      .min(1, "Enter your weight")
      .refine((v) => Number.isFinite(Number(v)) && Number(v) > 0, "Enter a number"),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { date: today, weight: "" },
  });
  const { register, handleSubmit, formState, setError, reset } = form;
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (v) => {
    try {
      const result = await log.mutateAsync({
        date: v.date,
        weightKg: toKg(Number(v.weight), unit),
      });
      toast.success(
        result === "updated" ? `Updated your entry for ${longDate(v.date)}` : "Weight logged",
      );
      reset({ date: v.date, weight: "" });
    } catch (err) {
      if (err instanceof ApiError) {
        const message = err.fieldError("weightKg") ?? err.fieldError("date");
        if (err.fieldError("weightKg")) {
          setError("weight", { message: message!.replace(/\d+ kg/g, (m) => toUnitText(m, unit)) });
        } else if (err.fieldError("date")) setError("date", { message: message! });
        else setError("root", { message: err.message });
      } else {
        setError("root", { message: "Something went wrong. Try again." });
      }
    }
  });

  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle className="text-lg">Log weight</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {errors.root?.message ? <FormAlert>{errors.root.message}</FormAlert> : null}
          <Field
            id={`${id}-weight`}
            label={`Weight (${unitLabel(unit)})`}
            error={errors.weight?.message}
          >
            <Input
              id={`${id}-weight`}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={Boolean(errors.weight)}
              aria-describedby={describedBy(`${id}-weight`, errors.weight?.message)}
              {...register("weight")}
            />
          </Field>
          <Field
            id={`${id}-date`}
            label="Date"
            error={errors.date?.message}
            hint="One entry per day; logging the same day again replaces it."
          >
            <Input
              id={`${id}-date`}
              type="date"
              max={today}
              aria-invalid={Boolean(errors.date)}
              aria-describedby={describedBy(
                `${id}-date`,
                errors.date?.message,
                "One entry per day; logging the same day again replaces it.",
              )}
              {...register("date")}
            />
          </Field>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** "20 kg" in an API message -> the user's unit. */
function toUnitText(kgText: string, unit: WeightUnit) {
  const kg = Number.parseFloat(kgText);
  return `${Math.round(displayWeight(kg, unit))} ${unitLabel(unit)}`;
}

function Trend({ unit }: { unit: WeightUnit }) {
  const [range, setRange] = useState<PresetRange>("3m");
  const trend = useBodyWeightTrend(range);
  const fmt = (v: number) => `${Math.round(v * 10) / 10} ${unitLabel(unit)}`;

  if (trend.isError) {
    return <ErrorState message={trend.error.message} onRetry={() => trend.refetch()} />;
  }
  const points = trend.data?.points ?? [];
  const change = trend.data?.changeKg;
  const description =
    change == null
      ? "Log at least two days to see a trend."
      : `7-day average ${change > 0 ? "up" : change < 0 ? "down" : "unchanged"}${
          change !== 0 ? ` ${fmt(Math.abs(displayWeight(change, unit)))}` : ""
        } in this period.`;

  return (
    <div className="grid content-start gap-3">
      <RangeChips label="Period" options={TREND_RANGES} value={range} onChange={setRange} />
      {!trend.data ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : (
        <ChartCard
          title="Trend"
          description={description}
          dimmed={trend.isPlaceholderData}
          table={
            points.length > 0 ? (
              <DataTable
                caption="Body weight entries and 7-day average"
                rows={[...points].reverse()}
                rowKey={(p) => p.date}
                columns={[
                  { key: "date", label: "Date", render: (p) => longDate(p.date) },
                  {
                    key: "weight",
                    label: "Weight",
                    numeric: true,
                    render: (p) => fmt(displayWeight(p.weightKg, unit)),
                  },
                  {
                    key: "trend",
                    label: "7-day average",
                    numeric: true,
                    render: (p) => fmt(displayWeight(p.trendKg, unit)),
                  },
                ]}
              />
            ) : undefined
          }
          chart={
            points.length === 0 ? (
              <ChartEmpty>
                No entries in this period. Log your weight to start the chart.
              </ChartEmpty>
            ) : (
              <LineChart
                label={`Body weight, ${points.length} entries`}
                formatValue={fmt}
                height={240}
                series={[
                  {
                    key: "trend",
                    label: "7-day average",
                    color: "var(--chart-1)",
                    points: points.map((p) => ({
                      date: p.date,
                      value: displayWeight(p.trendKg, unit),
                    })),
                  },
                  {
                    key: "weight",
                    label: "Weigh-in",
                    color: "var(--chart-2)",
                    style: "dots",
                    points: points.map((p) => ({
                      date: p.date,
                      value: displayWeight(p.weightKg, unit),
                    })),
                  },
                ]}
              />
            )
          }
        />
      )}
    </div>
  );
}

function Entries({ unit }: { unit: WeightUnit }) {
  const { readOnly } = useViewAs();
  const entries = useBodyWeightEntries();
  const del = useDeleteBodyWeight();
  const [deleting, setDeleting] = useState<BodyWeightEntryDto | null>(null);

  if (entries.isError) {
    return <ErrorState message={entries.error.message} onRetry={() => entries.refetch()} />;
  }
  if (!entries.data) return <Skeleton className="h-48 rounded-xl" />;
  const items = entries.data.pages.flatMap((p) => p.items);

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Scale}
        title="No weigh-ins yet"
        description="Your entries appear here. A few a week is enough to see the trend."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Entries</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ul className="grid gap-1">
          {items.map((e) => (
            <li
              key={e.id}
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 odd:bg-muted/40"
            >
              <span>{longDate(e.date)}</span>
              <span className="flex items-center gap-2">
                <span className="font-medium tabular-nums">
                  {displayWeight(e.weightKg, unit)} {unitLabel(unit)}
                </span>
                {readOnly ? null : (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete the entry for ${longDate(e.date)}`}
                    onClick={() => setDeleting(e)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {entries.hasNextPage ? (
          <Button
            variant="outline"
            className="w-fit"
            disabled={entries.isFetchingNextPage}
            onClick={() => entries.fetchNextPage()}
          >
            {entries.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </CardContent>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this entry?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `${longDate(deleting.date)}: ${displayWeight(deleting.weightKg, unit)} ${unitLabel(unit)}.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={del.isPending}
              onClick={() =>
                deleting &&
                del.mutate(deleting.id, {
                  onSuccess: () => {
                    toast.success("Entry deleted");
                    setDeleting(null);
                  },
                  onError: (err) => toast.error(err.message),
                })
              }
            >
              Delete entry
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
