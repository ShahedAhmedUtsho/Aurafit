"use client";

import {
  EQUIPMENT,
  EXERCISE_TYPES,
  type ExerciseCreateInput,
  type ExerciseDto,
} from "@aurafit/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useId } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Chip } from "@/components/filter-chips";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useCreateSharedExercise, useUpdateSharedExercise } from "@/hooks/use-admin";
import { useCreateExercise, useMuscleGroups, useUpdateExercise } from "@/hooks/use-exercises";
import { ApiError } from "@/lib/api/client";
import { EQUIPMENT_LABELS, EXERCISE_TYPE_LABELS } from "@/lib/labels";

const formSchema = z.object({
  name: z.string().trim().min(1, "Give the exercise a name").max(100, "Use at most 100 characters"),
  type: z.enum(EXERCISE_TYPES),
  equipment: z.enum(EQUIPMENT),
  instructions: z.string().trim().max(2000, "Use at most 2000 characters"),
  primary: z.array(z.string()).max(10),
  secondary: z.array(z.string()).max(10),
});
type FormValues = z.infer<typeof formSchema>;

function toValues(exercise?: ExerciseDto): FormValues {
  return {
    name: exercise?.name ?? "",
    type: exercise?.type ?? "WEIGHT_REPS",
    equipment: exercise?.equipment ?? "BARBELL",
    instructions: exercise?.instructions ?? "",
    primary: exercise?.muscles.filter((m) => m.role === "PRIMARY").map((m) => m.id) ?? [],
    secondary: exercise?.muscles.filter((m) => m.role === "SECONDARY").map((m) => m.id) ?? [],
  };
}

function toInput(values: FormValues): ExerciseCreateInput {
  return {
    name: values.name,
    type: values.type,
    equipment: values.equipment,
    instructions: values.instructions || null,
    muscles: [
      ...values.primary.map((muscleGroupId) => ({ muscleGroupId, role: "PRIMARY" as const })),
      ...values.secondary.map((muscleGroupId) => ({ muscleGroupId, role: "SECONDARY" as const })),
    ],
  };
}

/**
 * Create a custom exercise, or edit one (pass `exercise`). With `shared`, an
 * admin creates or edits an exercise of the shared library instead.
 */
export function ExerciseFormSheet({
  open,
  onOpenChange,
  exercise,
  initialName,
  onSaved,
  shared = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exercise?: ExerciseDto;
  /** Pre-fills the name, e.g. from what the user searched for. */
  initialName?: string;
  onSaved?: (exercise: ExerciseDto) => void;
  shared?: boolean;
}) {
  const id = useId();
  const editing = Boolean(exercise);
  const muscles = useMuscleGroups();
  const createCustom = useCreateExercise();
  const updateCustom = useUpdateExercise();
  const createShared = useCreateSharedExercise();
  const updateShared = useUpdateSharedExercise();
  const create = shared ? createShared : createCustom;
  const update = shared ? updateShared : updateCustom;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: toValues(exercise),
  });
  const { register, handleSubmit, formState, reset, setError, control } = form;
  const { errors, isSubmitting } = formState;

  // Start fresh each time the sheet opens.
  useEffect(() => {
    if (open) {
      const values = toValues(exercise);
      if (!exercise && initialName) values.name = initialName;
      reset(values);
    }
  }, [open, exercise, initialName, reset]);

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = exercise
        ? await update.mutateAsync({ id: exercise.id, input: toInput(values) })
        : await create.mutateAsync(toInput(values));
      toast.success(
        editing
          ? "Exercise updated"
          : `${saved.name} added to ${shared ? "the shared library" : "your exercises"}`,
      );
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      if (err instanceof ApiError) {
        const nameError = err.fieldError("name");
        if (nameError || err.status === 409) {
          setError("name", {
            message:
              nameError ??
              (shared
                ? "The shared library already has an exercise with this name"
                : "You already have an exercise with this name"),
          });
          return;
        }
        setError("root", { message: err.message });
      } else {
        setError("root", { message: "Something went wrong. Try again." });
      }
    }
  });

  const muscleField = (name: "primary" | "secondary", other: "primary" | "secondary") => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div role="group" aria-labelledby={`${id}-${name}-label`} className="flex flex-wrap gap-2">
          {muscles.data?.map((m) => {
            const active = field.value.includes(m.id);
            return (
              <Chip
                key={m.id}
                active={active}
                onClick={() => {
                  // Read the live value: two fast taps must not overwrite each other.
                  const current = form.getValues(name);
                  if (current.includes(m.id)) {
                    field.onChange(current.filter((v) => v !== m.id));
                  } else {
                    field.onChange([...current, m.id]);
                    // A muscle is primary or secondary, never both.
                    const otherValues = form.getValues(other);
                    if (otherValues.includes(m.id)) {
                      form.setValue(
                        other,
                        otherValues.filter((v) => v !== m.id),
                        { shouldDirty: true },
                      );
                    }
                  }
                }}
              >
                {m.name}
              </Chip>
            );
          })}
        </div>
      )}
    />
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle className="text-lg">{editing ? "Edit exercise" : "New exercise"}</SheetTitle>
          <SheetDescription>
            {editing
              ? "Changes show everywhere this exercise is used."
              : shared
                ? "Shared exercises are visible to every user."
                : "Custom exercises are only visible to you."}
          </SheetDescription>
        </SheetHeader>

        <form
          id={`${id}-form`}
          onSubmit={onSubmit}
          noValidate
          className="grid flex-1 content-start gap-5 overflow-y-auto p-4"
        >
          {errors.root?.message ? <FormAlert>{errors.root.message}</FormAlert> : null}

          <Field id={`${id}-name`} label="Name" error={errors.name?.message}>
            <Input
              id={`${id}-name`}
              autoComplete="off"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={describedBy(`${id}-name`, errors.name?.message)}
              {...register("name")}
            />
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={`${id}-type`}
              label="Logged as"
              hint={editing ? undefined : "How you record each set."}
            >
              <NativeSelect
                id={`${id}-type`}
                aria-describedby={editing ? undefined : `${id}-type-hint`}
                {...register("type")}
              >
                {EXERCISE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {EXERCISE_TYPE_LABELS[t]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field id={`${id}-equipment`} label="Equipment">
              <NativeSelect id={`${id}-equipment`} {...register("equipment")}>
                {EQUIPMENT.map((e) => (
                  <option key={e} value={e}>
                    {EQUIPMENT_LABELS[e]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>

          <div className="grid gap-2">
            <p id={`${id}-primary-label`} className="text-sm font-medium">
              Primary muscles
            </p>
            <p className="-mt-1 text-sm text-muted-foreground">
              Count as a full set in your weekly volume.
            </p>
            {muscleField("primary", "secondary")}
          </div>
          <div className="grid gap-2">
            <p id={`${id}-secondary-label`} className="text-sm font-medium">
              Secondary muscles
            </p>
            <p className="-mt-1 text-sm text-muted-foreground">Count as half a set.</p>
            {muscleField("secondary", "primary")}
          </div>

          <Field
            id={`${id}-instructions`}
            label="Instructions (optional)"
            error={errors.instructions?.message}
          >
            <Textarea
              id={`${id}-instructions`}
              rows={4}
              aria-invalid={Boolean(errors.instructions)}
              aria-describedby={describedBy(`${id}-instructions`, errors.instructions?.message)}
              {...register("instructions")}
            />
          </Field>
        </form>

        <SheetFooter className="flex-row border-t">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form={`${id}-form`} className="flex-1" disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : editing ? "Save changes" : "Add exercise"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
