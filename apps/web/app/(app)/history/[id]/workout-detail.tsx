"use client";

import type { ExerciseType, SetDto, WorkoutDetailDto } from "@aurafit/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Clock,
  Dumbbell,
  Layers,
  Pencil,
  SearchX,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { describedBy, Field } from "@/components/forms/field";
import { FormAlert } from "@/components/forms/form-alert";
import { StatTile } from "@/components/stat-tile";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useMe } from "@/hooks/use-me";
import {
  useDeletePastSet,
  useDeleteWorkout,
  useEditPastSet,
  useUpdateWorkout,
  useWorkout,
} from "@/hooks/use-workouts";
import { ApiError } from "@/lib/api/client";
import { formatWorkoutDate, fromDateTimeLocal, toDateTimeLocal } from "@/lib/dates";
import { displayWeight, toKg, unitLabel, type WeightUnit } from "@/lib/units";
import { formatDuration, formatSet, formatVolume, PR_LABELS } from "@/lib/workout/format";
import { useViewAs } from "@/lib/view-as";

export function WorkoutDetail({ id }: { id: string }) {
  const view = useViewAs();
  const workout = useWorkout(id);
  const me = useMe();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const del = useDeleteWorkout();
  const router = useRouter();

  if (workout.error instanceof ApiError && workout.error.status === 404) {
    return (
      <EmptyState
        icon={SearchX}
        title="Workout not found"
        description="It may have been deleted."
        action={
          <Button asChild>
            <Link href={view.href("/history")}>Back to history</Link>
          </Button>
        }
      />
    );
  }
  const error = workout.error ?? me.error;
  if (error) return <ErrorState message={error.message} onRetry={() => workout.refetch()} />;
  if (!workout.data || !me.data) {
    return (
      <div className="grid gap-4" aria-busy="true">
        <span className="sr-only">Loading workout</span>
        <Skeleton className="h-16 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  const w = workout.data;
  const unit = me.data.settings.unit;
  const s = w.summary;

  const onDelete = () =>
    del.mutate(w.id, {
      onSuccess: () => {
        toast.success("Workout deleted");
        router.push("/history");
      },
      onError: (err) => toast.error(err.message),
    });

  return (
    <div className="grid gap-6">
      <Button variant="ghost" asChild className="w-fit">
        <Link href={view.href("/history")}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          History
        </Link>
      </Button>

      {editing ? (
        <WorkoutInfoForm workout={w} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold break-words md:text-3xl">{w.name}</h1>
            <p className="mt-1 text-muted-foreground">{formatWorkoutDate(w.startedAt)}</p>
            {w.notes ? <p className="mt-2 whitespace-pre-line text-sm">{w.notes}</p> : null}
          </div>
          {view.readOnly ? null : (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil data-icon="inline-start" aria-hidden="true" />
                Edit
              </Button>
              <Button variant="outline" onClick={() => setConfirmDelete(true)}>
                <Trash2 data-icon="inline-start" aria-hidden="true" />
                Delete
              </Button>
            </div>
          )}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          icon={<Clock />}
          label="Duration"
          value={s.durationSeconds ? formatDuration(s.durationSeconds) : "–"}
        />
        <StatTile icon={<Dumbbell />} label="Volume" value={formatVolume(s.totalVolumeKg, unit)} />
        <StatTile
          icon={<Layers />}
          label="Sets"
          value={`${s.setCount}${s.warmupSetCount ? ` + ${s.warmupSetCount} warm-up` : ""}`}
        />
        <StatTile icon={<Trophy />} label="Records" value={String(s.personalRecordCount)} />
      </dl>

      {w.exercises.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="No exercises"
          description="Nothing was logged in this workout."
        />
      ) : (
        <div className="grid gap-4">
          {w.exercises.map((e) => (
            <ExerciseSets
              key={e.id}
              workoutId={w.id}
              weId={e.id}
              exercise={e.exercise}
              sets={e.sets}
              notes={e.notes}
              unit={unit}
              editable={editing}
            />
          ))}
        </div>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this workout?</AlertDialogTitle>
            <AlertDialogDescription>
              {w.name} and its {s.setCount + s.warmupSetCount} sets are removed for good. Your
              records and stats are recalculated without it. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={del.isPending} onClick={onDelete}>
              {del.isPending ? "Deleting…" : "Delete workout"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ─── Name, notes and times ───────────────────────────────────────────────────

const infoSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Give the workout a name")
      .max(100, "Use at most 100 characters"),
    notes: z.string().trim().max(2000, "Use at most 2000 characters"),
    startedAt: z.string().min(1, "Choose a start time"),
    finishedAt: z.string(),
  })
  .refine((v) => !v.finishedAt || new Date(v.finishedAt) >= new Date(v.startedAt), {
    path: ["finishedAt"],
    message: "The finish must be after the start",
  });
type InfoValues = z.infer<typeof infoSchema>;

function WorkoutInfoForm({ workout, onDone }: { workout: WorkoutDetailDto; onDone: () => void }) {
  const id = useId();
  const update = useUpdateWorkout(workout.id);
  const form = useForm<InfoValues>({
    resolver: zodResolver(infoSchema),
    defaultValues: {
      name: workout.name,
      notes: workout.notes ?? "",
      startedAt: toDateTimeLocal(workout.startedAt),
      finishedAt: workout.finishedAt ? toDateTimeLocal(workout.finishedAt) : "",
    },
  });
  const { register, handleSubmit, formState, setError } = form;
  const { errors, isSubmitting } = formState;

  const onSubmit = handleSubmit(async (v) => {
    try {
      await update.mutateAsync({
        name: v.name,
        notes: v.notes || null,
        startedAt: fromDateTimeLocal(v.startedAt),
        ...(v.finishedAt ? { finishedAt: fromDateTimeLocal(v.finishedAt) } : {}),
      });
      toast.success("Workout updated");
      onDone();
    } catch (err) {
      if (err instanceof ApiError) {
        for (const field of ["name", "notes", "startedAt", "finishedAt"] as const) {
          const message = err.fieldError(field);
          if (message) setError(field, { message });
        }
        if (!err.errors.length) setError("root", { message: err.message });
      } else {
        setError("root", { message: "Something went wrong. Try again." });
      }
    }
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Edit workout</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-4">
          {errors.root?.message ? <FormAlert>{errors.root.message}</FormAlert> : null}
          <Field id={`${id}-name`} label="Name" error={errors.name?.message}>
            <Input
              id={`${id}-name`}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={describedBy(`${id}-name`, errors.name?.message)}
              {...register("name")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={`${id}-start`} label="Started" error={errors.startedAt?.message}>
              <Input
                id={`${id}-start`}
                type="datetime-local"
                aria-invalid={Boolean(errors.startedAt)}
                aria-describedby={describedBy(`${id}-start`, errors.startedAt?.message)}
                {...register("startedAt")}
              />
            </Field>
            <Field id={`${id}-finish`} label="Finished" error={errors.finishedAt?.message}>
              <Input
                id={`${id}-finish`}
                type="datetime-local"
                aria-invalid={Boolean(errors.finishedAt)}
                aria-describedby={describedBy(`${id}-finish`, errors.finishedAt?.message)}
                {...register("finishedAt")}
              />
            </Field>
          </div>
          <Field id={`${id}-notes`} label="Notes" error={errors.notes?.message}>
            <Textarea
              id={`${id}-notes`}
              rows={3}
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={describedBy(`${id}-notes`, errors.notes?.message)}
              {...register("notes")}
            />
          </Field>
          <p className="text-sm text-muted-foreground">
            Edit or delete single sets below. Records are recalculated when you save a change.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : "Save changes"}
            </Button>
            <Button type="button" variant="outline" onClick={onDone}>
              Done
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

// ─── Sets ────────────────────────────────────────────────────────────────────

function ExerciseSets({
  workoutId,
  weId,
  exercise,
  sets,
  notes,
  unit,
  editable,
}: {
  workoutId: string;
  weId: string;
  exercise: { id: string; name: string; type: ExerciseType };
  sets: SetDto[];
  notes: string | null;
  unit: WeightUnit;
  editable: boolean;
}) {
  const view = useViewAs();
  const [editingSet, setEditingSet] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SetDto | null>(null);
  const del = useDeletePastSet(workoutId);
  let working = 0;
  const labels = sets.map((set) =>
    set.setType === "WARMUP" ? "W" : set.setType === "DROP" ? "D" : String(++working),
  );

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">
          <Link
            href={view.href(`/progress/exercises/${exercise.id}`)}
            className="rounded outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {exercise.name}
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        {notes ? (
          <p className="text-sm whitespace-pre-line text-muted-foreground">{notes}</p>
        ) : null}
        {sets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No sets logged.</p>
        ) : (
          <ol className="grid gap-1">
            {sets.map((set, i) =>
              editingSet === set.id ? (
                <li key={set.id}>
                  <SetEditForm
                    workoutId={workoutId}
                    weId={weId}
                    type={exercise.type}
                    set={set}
                    unit={unit}
                    label={labels[i]!}
                    onDone={() => setEditingSet(null)}
                  />
                </li>
              ) : (
                <li
                  key={set.id}
                  className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 odd:bg-muted/40"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-6 text-center text-sm font-semibold text-muted-foreground">
                      <span className="sr-only">Set </span>
                      {labels[i]}
                    </span>
                    <span className="tabular-nums">{formatSet(exercise.type, set, unit)}</span>
                    {set.rpe != null ? (
                      <span className="text-sm text-muted-foreground">RPE {set.rpe}</span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-1">
                    {set.personalRecords.length > 0 ? (
                      <Badge
                        variant="secondary"
                        title={set.personalRecords.map((r) => PR_LABELS[r]).join(", ")}
                      >
                        <Trophy aria-hidden="true" />
                        PR
                        <span className="sr-only">
                          : {set.personalRecords.map((r) => PR_LABELS[r]).join(", ")}
                        </span>
                      </Badge>
                    ) : null}
                    {editable ? (
                      <>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit set ${labels[i]}`}
                          onClick={() => setEditingSet(set.id)}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete set ${labels[i]}`}
                          onClick={() => setDeleting(set)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </>
                    ) : null}
                  </span>
                </li>
              ),
            )}
          </ol>
        )}
      </CardContent>

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this set?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `${exercise.name}: ${formatSet(exercise.type, deleting, unit)}. ` : ""}
              Records for {exercise.name} are recalculated without it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={del.isPending}
              onClick={() =>
                deleting &&
                del.mutate(
                  { weId, setId: deleting.id },
                  {
                    onSuccess: () => {
                      toast.success("Set deleted");
                      setDeleting(null);
                    },
                    onError: (err) => toast.error(err.message),
                  },
                )
              }
            >
              Delete set
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/** Which numbers each exercise type records. */
const FIELDS: Record<ExerciseType, Array<"weight" | "reps" | "duration" | "distance">> = {
  WEIGHT_REPS: ["weight", "reps"],
  BODYWEIGHT_REPS: ["reps", "weight"],
  DURATION: ["duration", "weight"],
  DISTANCE_TIME: ["distance", "duration"],
};

function SetEditForm({
  workoutId,
  weId,
  type,
  set,
  unit,
  label,
  onDone,
}: {
  workoutId: string;
  weId: string;
  type: ExerciseType;
  set: SetDto;
  unit: WeightUnit;
  label: string;
  onDone: () => void;
}) {
  const id = useId();
  const edit = useEditPastSet(workoutId);
  const [values, setValues] = useState({
    weight: set.weightKg != null ? String(displayWeight(set.weightKg, unit)) : "",
    reps: set.reps != null ? String(set.reps) : "",
    duration: set.durationSeconds != null ? String(set.durationSeconds) : "",
    distance: set.distanceMeters != null ? String(set.distanceMeters) : "",
  });
  const [error, setError] = useState<string | null>(null);

  const labels = {
    weight:
      type === "WEIGHT_REPS" ? `Weight (${unitLabel(unit)})` : `Added weight (${unitLabel(unit)})`,
    reps: "Reps",
    duration: "Time (seconds)",
    distance: "Distance (m)",
  };
  const num = (v: string) => (v.trim() === "" ? null : Number(v));

  const save = () => {
    const weight = num(values.weight);
    const fields = FIELDS[type];
    const input = {
      ...(fields.includes("weight") && { weightKg: weight == null ? null : toKg(weight, unit) }),
      ...(fields.includes("reps") && { reps: num(values.reps) }),
      ...(fields.includes("duration") && { durationSeconds: num(values.duration) }),
      ...(fields.includes("distance") && { distanceMeters: num(values.distance) }),
    };
    if (Object.values(input).some((v) => v != null && (!Number.isFinite(v) || v < 0))) {
      setError("Use positive numbers.");
      return;
    }
    setError(null);
    edit.mutate(
      { weId, setId: set.id, input },
      {
        onSuccess: () => {
          toast.success("Set updated");
          onDone();
        },
        onError: (err) =>
          setError(
            err instanceof ApiError && err.errors.length
              ? err.errors.map((e) => e.message).join(". ")
              : err.message,
          ),
      },
    );
  };

  return (
    <div className="grid gap-3 rounded-lg border p-3">
      <p className="text-sm font-semibold">Set {label}</p>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid grid-cols-2 gap-3">
        {FIELDS[type].map((f) => (
          <Field key={f} id={`${id}-${f}`} label={labels[f]}>
            <Input
              id={`${id}-${f}`}
              inputMode="decimal"
              value={values[f]}
              onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))}
            />
          </Field>
        ))}
      </div>
      <div className="flex gap-2">
        <Button disabled={edit.isPending} onClick={save}>
          {edit.isPending ? "Saving…" : "Save set"}
        </Button>
        <Button variant="outline" onClick={onDone}>
          <X data-icon="inline-start" aria-hidden="true" />
          Cancel
        </Button>
      </div>
    </div>
  );
}
