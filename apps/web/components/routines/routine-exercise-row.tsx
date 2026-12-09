"use client";

import { cn } from "cn";
import { ArrowDown, ArrowUp, GripVertical, StickyNote, X } from "lucide-react";
import { useId, useState, type ComponentProps, type KeyboardEvent } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { describedBy } from "@/components/forms/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { EQUIPMENT_LABELS, formatRest, usesReps, usesWeight } from "@/lib/labels";
import { unitLabel, type WeightUnit } from "@/lib/units";
import { REST_PRESETS, type BuilderValues } from "./routine-form";

export function RoutineExerciseRow({
  index,
  total,
  unit,
  dragging,
  rowRef,
  handleProps,
  onMove,
  onRemove,
}: {
  index: number;
  total: number;
  unit: WeightUnit;
  dragging: boolean;
  rowRef: (node: HTMLElement | null) => void;
  handleProps: ComponentProps<"button">;
  onMove: (from: number, to: number, focus: "up" | "down" | "handle") => void;
  onRemove: (index: number) => void;
}) {
  const uid = useId();
  const { register, control, formState } = useFormContext<BuilderValues>();
  const row = useWatch({ control, name: `exercises.${index}` });
  const errors = formState.errors.exercises?.[index];
  const [showNotes, setShowNotes] = useState(Boolean(row?.notes));

  if (!row) return null;
  const reps = usesReps(row.type);
  const timed = row.type === "DURATION";
  const weighted = usesWeight(row.type);
  const position = `${index + 1} of ${total}`;

  const fieldId = (name: string) => `${uid}-${name}`;
  const error = (name: keyof NonNullable<typeof errors>) =>
    (errors?.[name] as { message?: string } | undefined)?.message;

  const onHandleKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowUp" && index > 0) {
      event.preventDefault();
      onMove(index, index - 1, "handle");
    } else if (event.key === "ArrowDown" && index < total - 1) {
      event.preventDefault();
      onMove(index, index + 1, "handle");
    }
  };

  const restValue = row.restSeconds;
  const restOptions = REST_PRESETS.includes(restValue)
    ? REST_PRESETS
    : [...REST_PRESETS, restValue].sort((a, b) => a - b);

  return (
    <li
      ref={rowRef}
      data-row-index={index}
      className={cn(
        "rounded-xl border bg-card transition-shadow",
        dragging && "relative z-10 border-primary shadow-lg ring-2 ring-primary/30",
      )}
    >
      <div className="flex items-center gap-1 border-b py-1 pr-1 pl-1">
        <button
          type="button"
          data-reorder="handle"
          aria-label={`Reorder ${row.name}, position ${position}. Use the arrow keys to move it.`}
          className="flex size-11 shrink-0 cursor-grab items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
          onKeyDown={onHandleKey}
          {...handleProps}
        >
          <GripVertical className="size-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 py-1">
          <p className="flex items-center gap-2">
            <span className="truncate font-medium">
              <span className="mr-1.5 text-muted-foreground tabular-nums">{index + 1}.</span>
              {row.name}
            </span>
            {row.archived ? (
              <Badge variant="outline" className="shrink-0">
                Archived
              </Badge>
            ) : null}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {EQUIPMENT_LABELS[row.equipment]}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          data-reorder="up"
          disabled={index === 0}
          onClick={() => onMove(index, index - 1, "up")}
          aria-label={`Move ${row.name} up`}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          data-reorder="down"
          disabled={index === total - 1}
          onClick={() => onMove(index, index + 1, "down")}
          aria-label={`Move ${row.name} down`}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onRemove(index)}
          aria-label={`Remove ${row.name}`}
          className="text-muted-foreground hover:text-destructive"
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-4">
        <NumberField
          id={fieldId("sets")}
          label="Sets"
          error={error("targetSets")}
          {...register(`exercises.${index}.targetSets`, { valueAsNumber: true })}
        />
        <div className="grid content-start gap-1.5">
          <Label htmlFor={fieldId("rest")}>Rest</Label>
          <NativeSelect
            id={fieldId("rest")}
            {...register(`exercises.${index}.restSeconds`, { valueAsNumber: true })}
          >
            {restOptions.map((s) => (
              <option key={s} value={s}>
                {s === 0 ? "No rest" : formatRest(s)}
              </option>
            ))}
          </NativeSelect>
        </div>

        {reps || timed ? (
          <fieldset className="col-span-2 grid content-start gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">
              {timed ? "Hold (seconds)" : "Rep range"}
            </legend>
            <div className="flex items-start gap-2">
              <NumberField
                id={fieldId("min")}
                label={timed ? "Minimum seconds" : "Minimum reps"}
                srOnlyLabel
                placeholder="min"
                error={error("repMin")}
                {...register(`exercises.${index}.repMin`, { valueAsNumber: true })}
              />
              <span className="mt-2.5 text-muted-foreground" aria-hidden="true">
                –
              </span>
              <NumberField
                id={fieldId("max")}
                label={timed ? "Maximum seconds" : "Maximum reps"}
                srOnlyLabel
                placeholder="max"
                error={error("repMax")}
                {...register(`exercises.${index}.repMax`, { valueAsNumber: true })}
              />
            </div>
          </fieldset>
        ) : null}

        {weighted ? (
          <NumberField
            id={fieldId("increment")}
            label={`Increment (${unitLabel(unit)})`}
            decimal
            error={error("increment")}
            {...register(`exercises.${index}.increment`, { valueAsNumber: true })}
          />
        ) : null}

        <div className="col-span-2 sm:col-span-4">
          {showNotes ? (
            <div className="grid gap-1.5">
              <Label htmlFor={fieldId("notes")}>Notes</Label>
              <Textarea
                id={fieldId("notes")}
                rows={2}
                placeholder="Seat height 4, pause at the bottom…"
                aria-invalid={Boolean(error("notes"))}
                aria-describedby={describedBy(fieldId("notes"), error("notes"))}
                {...register(`exercises.${index}.notes`)}
              />
              {error("notes") ? (
                <p id={`${fieldId("notes")}-error`} className="text-sm text-destructive">
                  {error("notes")}
                </p>
              ) : null}
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-11 text-muted-foreground md:h-9"
              onClick={() => setShowNotes(true)}
            >
              <StickyNote data-icon="inline-start" aria-hidden="true" />
              Add note
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

function NumberField({
  id,
  label,
  error,
  srOnlyLabel,
  decimal,
  ...props
}: ComponentProps<"input"> & {
  id: string;
  label: string;
  error?: string;
  srOnlyLabel?: boolean;
  decimal?: boolean;
}) {
  return (
    <div className="grid min-w-0 flex-1 content-start gap-1.5">
      <Label htmlFor={id} className={srOnlyLabel ? "sr-only" : undefined}>
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode={decimal ? "decimal" : "numeric"}
        step={decimal ? "any" : 1}
        min={0}
        className="tabular-nums"
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error)}
        {...props}
      />
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
