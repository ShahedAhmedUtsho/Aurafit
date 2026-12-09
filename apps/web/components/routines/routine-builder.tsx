"use client";

import {
  ROUTINE_MAX_EXERCISES,
  type ExerciseDto,
  type RoutineDto,
  type UserSettingsData,
} from "@aurafit/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { ListPlus, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import { FormProvider, useFieldArray, useForm, useWatch, type FieldPath } from "react-hook-form";
import { toast } from "sonner";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useCreateRoutine, useSaveRoutine } from "@/hooks/use-routines";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
import { ApiError } from "@/lib/api/client";
import { ExercisePickerSheet } from "./exercise-picker-sheet";
import { RoutineExerciseRow } from "./routine-exercise-row";
import {
  builderSchema,
  formFieldFromApi,
  newRow,
  toBuilderValues,
  toExerciseInputs,
  type BuilderValues,
} from "./routine-form";
import { useDragReorder } from "./use-drag-reorder";

type Settings = Pick<UserSettingsData, "unit" | "defaultIncrementKg" | "defaultRestSeconds">;

/** Create a routine (no `routine`) or edit one. */
export function RoutineBuilder({
  routine,
  settings,
}: {
  routine?: RoutineDto;
  settings: Settings;
}) {
  const id = useId();
  const unit = settings.unit;
  const editing = Boolean(routine);
  const initial = useMemo(() => toBuilderValues(routine, unit), [routine, unit]);

  const form = useForm<BuilderValues>({
    resolver: zodResolver(builderSchema),
    defaultValues: initial,
  });
  const { register, handleSubmit, formState, control, getValues, setError, reset } = form;
  const { fields, append, remove, insert, move } = useFieldArray({ control, name: "exercises" });
  const exercises = useWatch({ control, name: "exercises" });

  const [pickerOpen, setPickerOpen] = useState(false);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const [announcement, setAnnouncement] = useState("");
  const listRef = useRef<HTMLOListElement>(null);

  const create = useCreateRoutine();
  const save = useSaveRoutine(routine?.id ?? "");
  const guard = useUnsavedChanges(formState.isDirty && !formState.isSubmitSuccessful);

  const announce = (text: string) => setAnnouncement(text);

  const nameAt = (index: number) => getValues(`exercises.${index}.name`);

  // ─── Reordering ───────────────────────────────────────────────────────────
  const moveRow = useCallback((from: number, to: number) => move(from, to), [move]);

  const drag = useDragReorder({
    ids: fields.map((f) => f.id),
    move: moveRow,
    onDrop: (_, index) =>
      announce(`${nameAt(index)} moved to position ${index + 1} of ${fields.length}.`),
  });

  const onMove = (from: number, to: number, focus: "up" | "down" | "handle") => {
    if (to < 0 || to >= fields.length) return;
    const name = nameAt(from);
    move(from, to);
    announce(`${name} moved to position ${to + 1} of ${fields.length}.`);
    // Keep focus on the moved row. If its up/down button is now disabled
    // (top or bottom), fall back to the other one.
    requestAnimationFrame(() => {
      const row = listRef.current?.querySelector<HTMLElement>(`[data-row-index="${to}"]`);
      const wanted = row?.querySelector<HTMLButtonElement>(`[data-reorder="${focus}"]`);
      const fallback = row?.querySelector<HTMLButtonElement>(
        `[data-reorder="${focus === "up" ? "down" : "up"}"]`,
      );
      (wanted && !wanted.disabled ? wanted : (fallback ?? undefined))?.focus();
    });
  };

  // ─── Add and remove ───────────────────────────────────────────────────────
  const selectedCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of exercises ?? []) counts.set(e.exerciseId, (counts.get(e.exerciseId) ?? 0) + 1);
    return counts;
  }, [exercises]);

  const addExercise = (exercise: ExerciseDto) => {
    if (getValues("exercises").length >= ROUTINE_MAX_EXERCISES) return;
    append(newRow(exercise, settings), { shouldFocus: false });
  };

  const onRemove = (index: number) => {
    const item = getValues(`exercises.${index}`);
    remove(index);
    announce(`${item.name} removed.`);
    toast(`Removed ${item.name}`, {
      duration: 10_000,
      action: {
        label: "Undo",
        onClick: () => {
          const length = getValues("exercises").length;
          insert(Math.min(index, length), item, { shouldFocus: false });
          announce(`${item.name} is back.`);
        },
      },
    });
  };

  // ─── Save ─────────────────────────────────────────────────────────────────
  const onSubmit = handleSubmit(
    async (values) => {
      const inputs = toExerciseInputs(values.exercises, unit);
      try {
        if (!routine) {
          await create.mutateAsync({
            name: values.name,
            notes: values.notes || null,
            exercises: inputs,
          });
          toast.success(`${values.name} created`);
        } else {
          const detailsChanged = values.name !== initial.name || values.notes !== initial.notes;
          const exercisesChanged =
            JSON.stringify(inputs) !== JSON.stringify(toExerciseInputs(initial.exercises, unit));
          await save.mutateAsync({
            details: detailsChanged
              ? { name: values.name, notes: values.notes || null }
              : undefined,
            exercises: exercisesChanged ? inputs : undefined,
          });
          toast.success("Routine saved");
        }
        reset(values);
        guard.leave("/routines");
      } catch (err) {
        if (err instanceof ApiError && err.errors.length > 0) {
          let mapped = false;
          for (const e of err.errors) {
            const field = formFieldFromApi(e.field);
            if (field) {
              setError(field as FieldPath<BuilderValues>, { message: e.message });
              mapped = true;
            }
          }
          if (mapped) {
            setError("root", { message: "Some fields need a fix. They're highlighted below." });
            return;
          }
        }
        setError("root", {
          message: err instanceof Error ? err.message : "Could not save the routine. Try again.",
        });
      }
    },
    () => toast.error("Some fields need a fix. They're highlighted below."),
  );

  const isSaving = formState.isSubmitting;
  const full = fields.length >= ROUTINE_MAX_EXERCISES;

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="grid gap-6 pb-24 md:pb-0">
        {formState.errors.root?.message ? (
          <FormAlert>{formState.errors.root.message}</FormAlert>
        ) : null}

        <div className="grid gap-4 rounded-xl border bg-card p-4">
          <Field id={`${id}-name`} label="Routine name" error={formState.errors.name?.message}>
            <Input
              id={`${id}-name`}
              placeholder="Push Day"
              autoComplete="off"
              aria-invalid={Boolean(formState.errors.name)}
              aria-describedby={describedBy(`${id}-name`, formState.errors.name?.message)}
              {...register("name")}
            />
          </Field>
          <Field
            id={`${id}-notes`}
            label="Notes (optional)"
            error={formState.errors.notes?.message}
          >
            <Textarea
              id={`${id}-notes`}
              rows={2}
              placeholder="Warm up with band pull-aparts…"
              aria-invalid={Boolean(formState.errors.notes)}
              aria-describedby={describedBy(`${id}-notes`, formState.errors.notes?.message)}
              {...register("notes")}
            />
          </Field>
        </div>

        <section aria-labelledby={`${id}-exercises`} className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 id={`${id}-exercises`} className="text-lg font-semibold">
              Exercises
              {fields.length > 0 ? (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  {fields.length}
                </span>
              ) : null}
            </h2>
            {fields.length > 0 ? (
              <Button
                ref={addButtonRef}
                type="button"
                variant="outline"
                onClick={() => setPickerOpen(true)}
                disabled={full}
              >
                <Plus data-icon="inline-start" aria-hidden="true" />
                Add
              </Button>
            ) : null}
          </div>

          {fields.length === 0 ? (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-6 py-10 text-center outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                <ListPlus className="size-6" aria-hidden="true" />
              </span>
              <span className="font-semibold">Add your first exercise</span>
              <span className="text-sm text-muted-foreground">
                Search the library and tap to add. You can set targets and reorder after.
              </span>
            </button>
          ) : (
            <ol ref={listRef} className="grid gap-3">
              {fields.map((field, index) => (
                <RoutineExerciseRow
                  key={field.id}
                  index={index}
                  total={fields.length}
                  unit={unit}
                  dragging={drag.draggingId === field.id}
                  rowRef={drag.register(field.id)}
                  handleProps={drag.handleProps(field.id)}
                  onMove={onMove}
                  onRemove={onRemove}
                />
              ))}
            </ol>
          )}

          {fields.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              className="border-dashed"
              onClick={() => setPickerOpen(true)}
              disabled={full}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              {full ? `Maximum ${ROUTINE_MAX_EXERCISES} exercises` : "Add exercise"}
            </Button>
          ) : null}
        </section>

        {/* Phones: actions stay reachable above the tab bar. Desktop: inline. */}
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t bg-background/95 p-3 backdrop-blur md:static md:justify-end md:border-0 md:bg-transparent md:p-0">
          <Button type="button" variant="outline" className="flex-1 md:flex-none" asChild>
            <Link href="/routines">Cancel</Link>
          </Button>
          <Button type="submit" className="flex-1 md:flex-none" disabled={isSaving}>
            {isSaving ? "Saving…" : editing ? "Save changes" : "Create routine"}
          </Button>
        </div>

        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
      </form>

      <ExercisePickerSheet
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onAdd={addExercise}
        selectedCounts={selectedCounts}
        totalSelected={fields.length}
        full={full}
        fallbackFocus={() => addButtonRef.current}
      />

      <AlertDialog
        open={guard.pendingHref !== null}
        onOpenChange={(o) => !o && guard.cancelLeave()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              Your changes to this routine will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={guard.confirmLeave}>
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FormProvider>
  );
}
