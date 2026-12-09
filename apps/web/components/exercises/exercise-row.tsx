import type { ExerciseDto } from "@aurafit/shared";
import { Badge } from "@/components/ui/badge";
import { EQUIPMENT_LABELS } from "@/lib/labels";

/** Primary muscles first, e.g. "Chest, Triceps". */
export function primaryMuscles(exercise: Pick<ExerciseDto, "muscles">): string {
  return exercise.muscles
    .filter((m) => m.role === "PRIMARY")
    .map((m) => m.name)
    .join(", ");
}

/** The text part of an exercise list row; the caller decides what wraps it. */
export function ExerciseRowContent({ exercise }: { exercise: ExerciseDto }) {
  const muscles = primaryMuscles(exercise);
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
      <span className="flex items-center gap-2">
        <span className="truncate font-medium">{exercise.name}</span>
        {exercise.isCustom ? (
          <Badge variant="secondary" className="shrink-0">
            Custom
          </Badge>
        ) : null}
      </span>
      <span className="truncate text-sm text-muted-foreground">
        {EQUIPMENT_LABELS[exercise.equipment]}
        {muscles ? ` · ${muscles}` : ""}
      </span>
    </span>
  );
}
