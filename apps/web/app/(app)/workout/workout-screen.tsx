"use client";

import type { ActiveWorkoutDto, ExerciseDto, UserSettingsData } from "@aurafit/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Dumbbell, Flag, ListChecks, Play, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { PageHeader } from "@/components/page-header";
import { ExercisePickerSheet } from "@/components/routines/exercise-picker-sheet";
import { routineSummary } from "@/components/routines/routine-card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { ExerciseCard } from "@/components/workout/exercise-card";
import {
  useActiveWorkout,
  useAddWorkoutExercise,
  useDiscardWorkout,
  useFinishWorkout,
  useRemoveWorkoutExercise,
  useReorderWorkoutExercises,
} from "@/hooks/use-active-workout";
import { useMe } from "@/hooks/use-me";
import { useNow } from "@/hooks/use-now";
import { useRoutineList, useStartRoutine } from "@/hooks/use-routines";
import { queryKeys } from "@/lib/api/keys";
import { startWorkout } from "@/lib/api/workouts";
import { plannedFor, useWorkoutDrafts } from "@/lib/workout/drafts";
import { formatClock } from "@/lib/workout/format";

export function WorkoutScreen() {
  const active = useActiveWorkout();
  const me = useMe();
  const [leaving, setLeaving] = useState(false);

  if (active.isPending || me.isPending || leaving) return <ScreenSkeleton />;
  if (active.isError)
    return <ErrorState message={active.error.message} onRetry={() => active.refetch()} />;
  if (me.isError) return <ErrorState message={me.error.message} onRetry={() => me.refetch()} />;
  if (!active.data) return <StartOptions />;
  return (
    <LiveWorkout
      workout={active.data}
      settings={me.data.settings}
      onLeaving={() => setLeaving(true)}
    />
  );
}

function ScreenSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Loading workout</span>
      <Skeleton className="h-16 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}

// ─── No workout yet ──────────────────────────────────────────────────────────

function StartOptions() {
  const routines = useRoutineList(false);
  const start = useStartRoutine();
  const qc = useQueryClient();
  const startEmpty = useMutation({
    mutationFn: () => startWorkout({}),
    onSuccess: (workout) => qc.setQueryData(queryKeys.activeWorkout, workout),
    onError: (err) => toast.error(err.message),
  });
  const items = (routines.data?.pages.flatMap((p) => p.items) ?? []).filter(
    (r) => r.exercises.length > 0,
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Workout"
        description="Log your sets as you go. Every set is saved the moment you complete it."
      />
      <section aria-labelledby="start-routine" className="grid gap-3">
        <h2 id="start-routine" className="text-lg font-semibold">
          Start from a routine
        </h2>
        {routines.isPending ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : routines.isError ? (
          <ErrorState message={routines.error.message} onRetry={() => routines.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title="No routines yet"
            description="Make one, or copy a starter template. You can also start an empty workout below."
            action={
              <Button variant="outline" asChild>
                <Link href="/routines">Go to routines</Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {items.map((routine) => (
              <li key={routine.id} className="flex items-center gap-3 p-3 pl-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{routine.name}</p>
                  <p className="text-sm text-muted-foreground">{routineSummary(routine)}</p>
                </div>
                <Button
                  onClick={() => start.mutate(routine)}
                  disabled={start.isPending}
                  aria-label={`Start ${routine.name}`}
                >
                  <Play data-icon="inline-start" aria-hidden="true" />
                  {start.isPending && start.variables?.id === routine.id ? "Starting…" : "Start"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card p-6 text-center">
        <Dumbbell className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="font-medium">No plan today?</p>
        <p className="text-sm text-muted-foreground">Start empty and add exercises as you go.</p>
        <Button
          variant="outline"
          className="mt-2"
          onClick={() => startEmpty.mutate()}
          disabled={startEmpty.isPending}
        >
          <Plus data-icon="inline-start" aria-hidden="true" />
          {startEmpty.isPending ? "Starting…" : "Start empty workout"}
        </Button>
      </section>
    </div>
  );
}

// ─── The workout in progress ─────────────────────────────────────────────────

type Settings = Pick<UserSettingsData, "unit" | "defaultRestSeconds" | "defaultIncrementKg">;

function LiveWorkout({
  workout,
  settings,
  onLeaving,
}: {
  workout: ActiveWorkoutDto;
  settings: Settings;
  onLeaving: () => void;
}) {
  const router = useRouter();
  const now = useNow();
  const drafts = useWorkoutDrafts(workout.id);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirm, setConfirm] = useState<"finish" | "discard" | null>(null);

  const addExercise = useAddWorkoutExercise();
  const removeExercise = useRemoveWorkoutExercise();
  const reorder = useReorderWorkoutExercises();
  const finish = useFinishWorkout();
  const discard = useDiscardWorkout();

  const exercises = [...workout.exercises].sort((a, b) => a.position - b.position);
  const doneSets = exercises.reduce(
    (n, e) => n + e.sets.filter((s) => s.completedAt && !s.id.startsWith("temp-")).length,
    0,
  );
  const savingSets = exercises.some((e) => e.sets.some((s) => s.id.startsWith("temp-")));
  const plannedLeft = exercises.reduce((n, e) => n + plannedFor(e, drafts[e.id]).length, 0);
  // The first exercise with sets left is "current"; its next set opens by itself.
  const currentId = exercises.find((e) => plannedFor(e, drafts[e.id]).length > 0)?.id;
  const elapsed = now ? (now - new Date(workout.startedAt).getTime()) / 1000 : null;

  const selectedCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of workout.exercises)
      counts.set(e.exercise.id, (counts.get(e.exercise.id) ?? 0) + 1);
    return counts;
  }, [workout.exercises]);

  const move = (index: number, direction: -1 | 1) => {
    const ids = exercises.map((e) => e.id);
    const to = index + direction;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to]!, ids[index]!];
    reorder.mutate({ workoutId: workout.id, ids });
  };

  const onFinish = () =>
    finish.mutate(workout.id, {
      onSuccess: () => {
        onLeaving();
        router.replace(`/workout/summary/${workout.id}`);
      },
      onError: (err) => toast.error(err.message),
    });

  const onDiscard = () =>
    discard.mutate(workout.id, {
      onSuccess: () => toast.success("Workout discarded"),
      onError: (err) => toast.error(err.message),
    });

  return (
    <div className="grid gap-4 pb-28">
      {/* Header: stays visible while scrolling */}
      <div className="sticky top-14 z-20 -mx-4 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur md:top-0 md:-mx-8 md:px-8">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{workout.name}</h1>
          <p className="text-sm text-muted-foreground tabular-nums" aria-label="Time since start">
            {elapsed === null ? " " : formatClock(elapsed)}
            {" · "}
            {doneSets} {doneSets === 1 ? "set" : "sets"} done
          </p>
        </div>
        <Button onClick={() => setConfirm("finish")} disabled={finish.isPending}>
          <Flag data-icon="inline-start" aria-hidden="true" />
          Finish
        </Button>
      </div>

      {exercises.length === 0 ? (
        <EmptyState
          icon={Dumbbell}
          title="No exercises yet"
          description="Add the first exercise to start logging."
        />
      ) : (
        exercises.map((exercise, index) => (
          <ExerciseCard
            key={exercise.id}
            workoutId={workout.id}
            exercise={exercise}
            planned={drafts[exercise.id]}
            index={index}
            total={exercises.length}
            unit={settings.unit}
            defaultRestSeconds={settings.defaultRestSeconds}
            defaultIncrementKg={settings.defaultIncrementKg}
            onMove={(direction) => move(index, direction)}
            onRemove={() => removeExercise.mutate({ workoutId: workout.id, weId: exercise.id })}
            current={exercise.id === currentId}
          />
        ))
      )}

      <Button
        variant="outline"
        size="lg"
        onClick={() => setPickerOpen(true)}
        disabled={addExercise.isPending}
      >
        <Plus data-icon="inline-start" aria-hidden="true" />
        {addExercise.isPending ? "Adding…" : "Add exercise"}
      </Button>
      <Button
        variant="ghost"
        className="justify-self-center text-muted-foreground hover:text-destructive"
        onClick={() => setConfirm("discard")}
      >
        <Trash2 data-icon="inline-start" aria-hidden="true" />
        Discard workout
      </Button>

      <ExercisePickerSheet
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onAdd={(exercise: ExerciseDto) =>
          addExercise.mutate({ workoutId: workout.id, exerciseId: exercise.id })
        }
        selectedCounts={selectedCounts}
        totalSelected={workout.exercises.length}
        full={workout.exercises.length >= 50}
      />

      <AlertDialog open={confirm === "finish"} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {doneSets === 0 ? "Nothing logged yet" : "Finish workout?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {doneSets === 0
                ? "Complete at least one set before finishing, or discard this workout."
                : savingSets
                  ? "A set is still saving. Wait a moment, then finish."
                  : plannedLeft > 0
                    ? `${plannedLeft} planned ${plannedLeft === 1 ? "set wasn't" : "sets weren't"} logged and will be left out.`
                    : `${doneSets} ${doneSets === 1 ? "set" : "sets"} logged. Nice work.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{doneSets === 0 ? "OK" : "Keep going"}</AlertDialogCancel>
            {doneSets > 0 ? (
              <AlertDialogAction onClick={onFinish} disabled={savingSets}>
                Finish
              </AlertDialogAction>
            ) : null}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirm === "discard"} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard this workout?</AlertDialogTitle>
            <AlertDialogDescription>
              {doneSets > 0
                ? `The ${doneSets} ${doneSets === 1 ? "set" : "sets"} you logged will be thrown away. This can't be undone.`
                : "It won't be saved to your history. This can't be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onDiscard}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
