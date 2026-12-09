"use client";

import type { ExerciseDto } from "@aurafit/shared";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useDeleteExercise } from "@/hooks/use-exercises";
import { EQUIPMENT_LABELS, EXERCISE_TYPE_LABELS } from "@/lib/labels";

/** Everything about one exercise. Custom ones can be edited or deleted here. */
export function ExerciseDetailSheet({
  exercise,
  onOpenChange,
  onEdit,
}: {
  exercise: ExerciseDto | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (exercise: ExerciseDto) => void;
}) {
  const remove = useDeleteExercise();
  const primary = exercise?.muscles.filter((m) => m.role === "PRIMARY") ?? [];
  const secondary = exercise?.muscles.filter((m) => m.role === "SECONDARY") ?? [];

  const onDelete = async () => {
    if (!exercise) return;
    try {
      const { archived } = await remove.mutateAsync(exercise.id);
      toast.success(
        archived
          ? `${exercise.name} archived. Your past workouts still show it.`
          : `${exercise.name} deleted`,
      );
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete the exercise");
    }
  };

  return (
    <Sheet open={exercise !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        {exercise ? (
          <>
            <SheetHeader className="border-b pr-12">
              <SheetTitle className="text-lg">{exercise.name}</SheetTitle>
              <SheetDescription>
                {EQUIPMENT_LABELS[exercise.equipment]} · {EXERCISE_TYPE_LABELS[exercise.type]}
              </SheetDescription>
              <div className="mt-2 flex flex-wrap gap-2">
                {exercise.isCustom ? <Badge variant="secondary">Custom</Badge> : null}
                {exercise.archivedAt ? <Badge variant="outline">Archived</Badge> : null}
              </div>
            </SheetHeader>

            <div className="grid flex-1 content-start gap-6 overflow-y-auto p-4">
              <MuscleList title="Primary muscles" muscles={primary} />
              {secondary.length > 0 ? (
                <MuscleList title="Secondary muscles" muscles={secondary} />
              ) : null}
              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Instructions</h3>
                {exercise.instructions ? (
                  <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                    {exercise.instructions}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">No instructions added.</p>
                )}
              </section>
            </div>

            {exercise.isCustom ? (
              <SheetFooter className="flex-row border-t">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive" className="flex-1" disabled={remove.isPending}>
                      <Trash2 data-icon="inline-start" aria-hidden="true" />
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete {exercise.name}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        It will be removed from your routines. If you have logged it in a workout,
                        it is archived instead so your history stays complete.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={onDelete}>
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button className="flex-1" onClick={() => onEdit(exercise)}>
                  <Pencil data-icon="inline-start" aria-hidden="true" />
                  Edit
                </Button>
              </SheetFooter>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function MuscleList({
  title,
  muscles,
}: {
  title: string;
  muscles: { id: string; name: string }[];
}) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {muscles.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {muscles.map((m) => (
            <li key={m.id}>
              <Badge variant="outline" className="h-7 px-3 text-sm">
                {m.name}
              </Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">None listed.</p>
      )}
    </section>
  );
}
