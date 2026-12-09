"use client";

import { SET_TYPES, type ExerciseType, type SetType } from "@aurafit/shared";
import { cn } from "cn";
import { Check, Trash2 } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { displayWeight, toKg, unitLabel, weightStep, type WeightUnit } from "@/lib/units";
import { Stepper } from "./stepper";

export interface SetValues {
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rpe: number | null;
}

export const SET_TYPE_LABELS: Record<SetType, string> = {
  WARMUP: "Warm-up",
  WORKING: "Working",
  DROP: "Drop",
};

const RPE_OPTIONS = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

/** "8 · 2 reps left". Half steps mean "maybe one more". */
function rpeLabel(r: number) {
  if (r === 10) return "10 · max effort";
  if (!Number.isInteger(r)) return `${r} · maybe ${10 - r - 0.5} or ${10 - r + 0.5} left`;
  const left = 10 - r;
  return `${r} · ${left} ${left === 1 ? "rep" : "reps"} left`;
}

/** What a set of this exercise type needs before it can be logged. */
export function canLog(type: ExerciseType, v: SetValues): boolean {
  switch (type) {
    case "WEIGHT_REPS":
      return v.weightKg != null && v.reps != null;
    case "BODYWEIGHT_REPS":
      return v.reps != null;
    case "DURATION":
      return v.durationSeconds != null;
    case "DISTANCE_TIME":
      return v.distanceMeters != null || v.durationSeconds != null;
  }
}

/**
 * The open set: steppers for this exercise type, set type, optional RPE, and
 * one big button. Used for the next planned set and for editing a logged one.
 */
export function SetEditor({
  type,
  values,
  onChange,
  unit,
  incrementKg,
  mode,
  onSubmit,
  onDelete,
  busy,
}: {
  type: ExerciseType;
  values: SetValues;
  onChange: (patch: Partial<SetValues>) => void;
  unit: WeightUnit;
  incrementKg: number;
  /** "plan": the next set to do. "edit": a set already logged. */
  mode: "plan" | "edit";
  onSubmit: () => void;
  onDelete: () => void;
  busy?: boolean;
}) {
  const id = useId();
  const ready = canLog(type, values);
  const wUnit = unitLabel(unit);

  const weight = (
    <Stepper
      label="Weight"
      suffix={wUnit}
      decimal
      value={values.weightKg == null ? null : displayWeight(values.weightKg, unit)}
      onChange={(v) => onChange({ weightKg: v == null ? null : toKg(v, unit) })}
      step={weightStep(incrementKg, unit)}
      max={unit === "KG" ? 1000 : 2200}
    />
  );
  const reps = (
    <Stepper
      label="Reps"
      value={values.reps}
      onChange={(v) => onChange({ reps: v })}
      step={1}
      max={999}
    />
  );

  let fields: React.ReactNode;
  switch (type) {
    case "WEIGHT_REPS":
      fields = (
        <>
          {weight}
          {reps}
        </>
      );
      break;
    case "BODYWEIGHT_REPS":
      fields = reps;
      break;
    case "DURATION":
      fields = (
        <Stepper
          label="Seconds"
          value={values.durationSeconds}
          onChange={(v) => onChange({ durationSeconds: v })}
          step={5}
          max={86_400}
        />
      );
      break;
    case "DISTANCE_TIME":
      fields = (
        <>
          <Stepper
            label="Distance"
            suffix="m"
            value={values.distanceMeters}
            onChange={(v) => onChange({ distanceMeters: v })}
            step={100}
            max={1_000_000}
          />
          <Stepper
            label="Minutes"
            decimal
            value={
              values.durationSeconds == null
                ? null
                : Math.round((values.durationSeconds / 60) * 100) / 100
            }
            onChange={(v) => onChange({ durationSeconds: v == null ? null : Math.round(v * 60) })}
            step={1}
            max={1440}
          />
        </>
      );
      break;
  }

  return (
    <div className="grid gap-4 rounded-xl border border-primary/40 bg-primary/[0.03] p-3">
      <div
        role="radiogroup"
        aria-label="Set type"
        className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
      >
        {SET_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={values.setType === t}
            onClick={() => onChange({ setType: t })}
            className={cn(
              "h-11 rounded-md text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
              values.setType === t
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {SET_TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      <div
        className={cn(
          "grid gap-3",
          type !== "BODYWEIGHT_REPS" && type !== "DURATION" && "min-[380px]:grid-cols-2",
        )}
      >
        {fields}
      </div>

      <div className="flex items-end gap-3">
        <div className="grid flex-1 gap-1.5">
          <label htmlFor={`${id}-rpe`} className="text-sm font-medium text-muted-foreground">
            Effort (RPE, optional)
          </label>
          <NativeSelect
            id={`${id}-rpe`}
            value={values.rpe ?? ""}
            onChange={(e) =>
              onChange({ rpe: e.target.value === "" ? null : Number(e.target.value) })
            }
          >
            <option value="">Not set</option>
            {RPE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {rpeLabel(r)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onDelete}
          disabled={busy}
          aria-label={mode === "plan" ? "Remove this set" : "Delete this set"}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      <Button
        type="button"
        size="lg"
        className="h-14 w-full text-base"
        onClick={onSubmit}
        disabled={!ready || busy}
      >
        <Check data-icon="inline-start" className="size-5" aria-hidden="true" />
        {mode === "plan" ? "Complete set" : "Save changes"}
      </Button>
      {!ready ? (
        <p className="-mt-2 text-center text-sm text-muted-foreground">
          {type === "WEIGHT_REPS"
            ? "Enter the weight and reps to log this set."
            : "Enter a value to log this set."}
        </p>
      ) : null}
    </div>
  );
}
