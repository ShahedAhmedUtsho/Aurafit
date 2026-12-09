"use client";

import type {
  ActiveWorkoutDto,
  ActiveWorkoutExerciseDto,
  NewPersonalRecordDto,
  SetDto,
  SetUpdateInput,
} from "@aurafit/shared";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { queryKeys } from "@/lib/api/keys";
import {
  addSet,
  addWorkoutExercise,
  deleteSet,
  discardWorkout,
  finishWorkout,
  getActiveWorkout,
  removeWorkoutExercise,
  reorderWorkoutExercises,
  updateSet,
  updateWorkoutExercise,
} from "@/lib/api/workouts";
import { clearDrafts, setPlanned, type PlannedSet } from "@/lib/workout/drafts";
import { PR_LABELS } from "@/lib/workout/format";
import { stopRest } from "@/lib/workout/rest-timer";

const key = queryKeys.activeWorkout;

export function useActiveWorkout() {
  return useQuery({ queryKey: key, queryFn: getActiveWorkout });
}

// ─── Cache helpers ───────────────────────────────────────────────────────────

type Updater = (w: ActiveWorkoutDto) => ActiveWorkoutDto;

async function optimistic(qc: QueryClient, update: Updater) {
  // Stop an in-flight refetch from overwriting the optimistic change.
  await qc.cancelQueries({ queryKey: key });
  const previous = qc.getQueryData<ActiveWorkoutDto | null>(key);
  if (previous) qc.setQueryData(key, update(previous));
  return { previous };
}

const patch = (qc: QueryClient, update: Updater) =>
  qc.setQueryData<ActiveWorkoutDto | null>(key, (w) => (w ? update(w) : w));

const mapExercise =
  (weId: string, fn: (e: ActiveWorkoutExerciseDto) => ActiveWorkoutExerciseDto): Updater =>
  (w) => ({ ...w, exercises: w.exercises.map((e) => (e.id === weId ? fn(e) : e)) });

/** The saved set, with the records it just broke (the API reports live records separately). */
function withRecords(set: SetDto, records: NewPersonalRecordDto[]): SetDto {
  const types = new Set([...set.personalRecords, ...records.map((r) => r.type)]);
  return { ...set, personalRecords: [...types] };
}

function prToast(records: NewPersonalRecordDto[]) {
  for (const r of records) {
    toast.success(`New PR: ${r.exerciseName}`, { description: PR_LABELS[r.type] });
  }
}

function errorToast(err: Error, what: string) {
  toast.error(`${what} not saved`, { description: err.message });
}

// ─── Sets ────────────────────────────────────────────────────────────────────

/**
 * After a set is logged, the planned sets after it take its values where they
 * have none yet: enter 40 kg once on a first-time exercise, not three times.
 */
function fillFrom(done: PlannedSet, rest: PlannedSet[]): PlannedSet[] {
  return rest.map((p) => ({
    ...p,
    weightKg: p.weightKg ?? done.weightKg,
    reps: p.reps ?? done.reps,
    durationSeconds: p.durationSeconds ?? done.durationSeconds,
    distanceMeters: p.distanceMeters ?? done.distanceMeters,
  }));
}

export interface CompleteSetInput {
  workoutId: string;
  exercise: ActiveWorkoutExerciseDto;
  row: PlannedSet;
  /** The planned rows as they were, to put back if saving fails. */
  plannedBefore: PlannedSet[];
}

/** Logs a planned row: it shows as done at once, and is rolled back if the save fails. */
export function useCompleteSet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ workoutId, exercise, row }: CompleteSetInput) =>
      addSet(workoutId, exercise.id, {
        setType: row.setType,
        weightKg: row.weightKg,
        reps: row.reps,
        durationSeconds: row.durationSeconds,
        distanceMeters: row.distanceMeters,
        rpe: row.rpe,
        completed: true,
      }),
    onMutate: async ({ workoutId, exercise, row, plannedBefore }) => {
      const temp: SetDto = {
        id: `temp-${row.key}`,
        position: exercise.sets.length,
        setType: row.setType,
        weightKg: row.weightKg,
        reps: row.reps,
        durationSeconds: row.durationSeconds,
        distanceMeters: row.distanceMeters,
        rpe: row.rpe,
        completedAt: new Date().toISOString(),
        personalRecords: [],
      };
      setPlanned(
        workoutId,
        exercise.id,
        fillFrom(
          row,
          plannedBefore.filter((p) => p.key !== row.key),
        ),
        exercise.sets.length + 1,
      );
      return optimistic(
        qc,
        mapExercise(exercise.id, (e) => ({ ...e, sets: [...e.sets, temp] })),
      );
    },
    onSuccess: (saved, { exercise, row }) => {
      patch(
        qc,
        mapExercise(exercise.id, (e) => ({
          ...e,
          sets: e.sets.map((s) =>
            s.id === `temp-${row.key}` ? withRecords(saved.set, saved.newPersonalRecords) : s,
          ),
        })),
      );
      prToast(saved.newPersonalRecords);
    },
    onError: (err, { workoutId, exercise, plannedBefore }, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
      setPlanned(workoutId, exercise.id, plannedBefore, exercise.sets.length);
      errorToast(err, "Set");
    },
  });
}

export function useUpdateSet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { workoutId: string; weId: string; setId: string; input: SetUpdateInput }) =>
      updateSet(v.workoutId, v.weId, v.setId, v.input),
    onMutate: ({ weId, setId, input }) =>
      optimistic(
        qc,
        mapExercise(weId, (e) => ({
          ...e,
          sets: e.sets.map((s) => {
            if (s.id !== setId) return s;
            const { completed, ...values } = input;
            return {
              ...s,
              ...values,
              completedAt:
                completed === undefined
                  ? s.completedAt
                  : completed
                    ? (s.completedAt ?? new Date().toISOString())
                    : null,
            };
          }),
        })),
      ),
    onSuccess: (saved, { weId, setId }) => {
      patch(
        qc,
        mapExercise(weId, (e) => ({
          ...e,
          sets: e.sets.map((s) =>
            s.id === setId ? withRecords(saved.set, saved.newPersonalRecords) : s,
          ),
        })),
      );
      prToast(saved.newPersonalRecords);
    },
    onError: (err, _v, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
      errorToast(err, "Change");
    },
  });
}

export function useDeleteSet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { workoutId: string; weId: string; setId: string }) =>
      deleteSet(v.workoutId, v.weId, v.setId),
    onMutate: ({ weId, setId }) =>
      optimistic(
        qc,
        mapExercise(weId, (e) => ({
          ...e,
          sets: e.sets.filter((s) => s.id !== setId).map((s, position) => ({ ...s, position })),
        })),
      ),
    onError: (err, _v, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
      errorToast(err, "Delete");
    },
  });
}

// ─── Exercises ───────────────────────────────────────────────────────────────

export function useAddWorkoutExercise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { workoutId: string; exerciseId: string }) =>
      addWorkoutExercise(v.workoutId, v.exerciseId),
    onSuccess: (added) => patch(qc, (w) => ({ ...w, exercises: [...w.exercises, added] })),
    onError: (err) => errorToast(err, "Exercise"),
  });
}

export function useRemoveWorkoutExercise() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { workoutId: string; weId: string }) =>
      removeWorkoutExercise(v.workoutId, v.weId),
    onMutate: ({ weId }) =>
      optimistic(qc, (w) => ({ ...w, exercises: w.exercises.filter((e) => e.id !== weId) })),
    onError: (err, _v, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
      errorToast(err, "Removal");
    },
  });
}

export function useReorderWorkoutExercises() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { workoutId: string; ids: string[] }) =>
      reorderWorkoutExercises(v.workoutId, v.ids),
    onMutate: ({ ids }) =>
      optimistic(qc, (w) => ({
        ...w,
        exercises: ids
          .map((id) => w.exercises.find((e) => e.id === id))
          .filter((e): e is ActiveWorkoutExerciseDto => Boolean(e))
          .map((e, position) => ({ ...e, position })),
      })),
    onError: (err, _v, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
      errorToast(err, "New order");
    },
  });
}

export function useUpdateExerciseNotes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { workoutId: string; weId: string; notes: string | null }) =>
      updateWorkoutExercise(v.workoutId, v.weId, v.notes),
    onMutate: ({ weId, notes }) =>
      optimistic(
        qc,
        mapExercise(weId, (e) => ({ ...e, notes })),
      ),
    onError: (err, _v, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
      errorToast(err, "Note");
    },
  });
}

// ─── Finish and discard ──────────────────────────────────────────────────────

function useAfterWorkoutEnds() {
  const qc = useQueryClient();
  return (workoutId: string) => {
    clearDrafts(workoutId);
    stopRest();
    qc.setQueryData(key, null);
    // History, stats and records all changed.
    void qc.invalidateQueries({ queryKey: ["workouts"] });
    void qc.invalidateQueries({ queryKey: queryKeys.stats });
  };
}

export function useFinishWorkout() {
  const after = useAfterWorkoutEnds();
  return useMutation({
    mutationFn: (workoutId: string) => finishWorkout(workoutId),
    onSuccess: (_result, workoutId) => after(workoutId),
  });
}

export function useDiscardWorkout() {
  const after = useAfterWorkoutEnds();
  return useMutation({
    mutationFn: (workoutId: string) => discardWorkout(workoutId),
    onSuccess: (_result, workoutId) => after(workoutId),
  });
}
