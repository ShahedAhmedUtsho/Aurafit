import type { Equipment, ExerciseType } from "@aurafit/shared";

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  BARBELL: "Barbell",
  DUMBBELL: "Dumbbell",
  CABLE: "Cable",
  MACHINE: "Machine",
  SMITH_MACHINE: "Smith machine",
  KETTLEBELL: "Kettlebell",
  BAND: "Band",
  BODYWEIGHT: "Bodyweight",
  CARDIO_MACHINE: "Cardio machine",
  OTHER: "Other",
};

export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  WEIGHT_REPS: "Weight and reps",
  BODYWEIGHT_REPS: "Bodyweight reps",
  DURATION: "Duration",
  DISTANCE_TIME: "Distance and time",
};

/** Exercise types where a weight increment means something. */
export const usesWeight = (type: ExerciseType) => type === "WEIGHT_REPS";

/** Types logged in reps (a rep range makes sense). */
export const usesReps = (type: ExerciseType) =>
  type === "WEIGHT_REPS" || type === "BODYWEIGHT_REPS";

export function formatRest(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s ? `${m} min ${s} s` : `${m} min`;
}
