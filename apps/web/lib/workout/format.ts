import type { ExerciseType, SetDto } from "@aurafit/shared";
import { displayWeight, unitLabel, type WeightUnit } from "@/lib/units";

/** 75 -> "1:15", 3725 -> "1:02:05". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.round(totalSeconds / 60);
  if (m < 1) return "Under 1 min";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

type SetValues = Pick<SetDto, "weightKg" | "reps" | "durationSeconds" | "distanceMeters">;

/** One set as short text, e.g. "60 kg × 8", "45 s", "2.5 km in 12:00". */
export function formatSet(type: ExerciseType, set: SetValues, unit: WeightUnit): string {
  const w = set.weightKg != null ? `${displayWeight(set.weightKg, unit)} ${unitLabel(unit)}` : null;
  switch (type) {
    case "WEIGHT_REPS":
      return `${w ?? "–"} × ${set.reps ?? "–"}`;
    case "BODYWEIGHT_REPS":
      return w && set.weightKg ? `${set.reps ?? "–"} reps +${w}` : `${set.reps ?? "–"} reps`;
    case "DURATION":
      return `${formatClock(set.durationSeconds ?? 0)}${w && set.weightKg ? ` +${w}` : ""}`;
    case "DISTANCE_TIME": {
      const parts = [];
      if (set.distanceMeters != null)
        parts.push(
          set.distanceMeters >= 1000
            ? `${Math.round(set.distanceMeters / 10) / 100} km`
            : `${set.distanceMeters} m`,
        );
      if (set.durationSeconds != null) parts.push(formatClock(set.durationSeconds));
      return parts.join(" in ") || "–";
    }
  }
}

export const PR_LABELS = {
  MAX_WEIGHT: "Heaviest weight",
  E1RM: "Best estimated 1RM",
  MAX_REPS_AT_WEIGHT: "Most reps at this weight",
  SET_VOLUME: "Biggest set volume",
} as const;

/** Total volume, rounded to whole units: "12,340 kg". */
export function formatVolume(kg: number, unit: WeightUnit): string {
  return `${Math.round(displayWeight(kg, unit)).toLocaleString()} ${unitLabel(unit)}`;
}

/** A record's value as text: a weight, reps at a weight, or a set volume. */
export function recordValue(
  r: { type: keyof typeof PR_LABELS; value: number; weightKg: number | null },
  unit: WeightUnit,
): string {
  if (r.type === "MAX_REPS_AT_WEIGHT") {
    const at = r.weightKg != null ? ` @ ${displayWeight(r.weightKg, unit)} ${unitLabel(unit)}` : "";
    return `${r.value} reps${at}`;
  }
  if (r.type === "SET_VOLUME") return formatVolume(r.value, unit);
  return `${displayWeight(r.value, unit)} ${unitLabel(unit)}`;
}
