"use client";

import type { ActiveWorkoutExerciseDto, SetDto, SetType } from "@aurafit/shared";
import { useSyncExternalStore } from "react";

/**
 * Planned sets: rows the user has not logged yet. They live only in this
 * browser (localStorage), prefilled from the suggestion and last time, and
 * become real sets on the server the moment one is completed. Logged sets are
 * always on the server, so a reload never loses them.
 */
export interface PlannedSet {
  key: string;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rpe: number | null;
}

/**
 * Planned rows of one exercise, and how many sets were logged when they were
 * saved. If more are logged now (from another device), that many rows are
 * already done and drop off the front.
 */
export interface StoredPlanned {
  logged: number;
  rows: PlannedSet[];
}

/** workoutExerciseId -> its planned rows. Missing = not touched yet (use the default). */
type WorkoutDrafts = Record<string, StoredPlanned>;

const PREFIX = "aurafit.workout-drafts.";
const EMPTY: WorkoutDrafts = {};
const cache = new Map<string, WorkoutDrafts>();
const listeners = new Set<() => void>();

function read(workoutId: string): WorkoutDrafts {
  const hit = cache.get(workoutId);
  if (hit) return hit;
  let value = EMPTY;
  try {
    const raw = window.localStorage.getItem(PREFIX + workoutId);
    if (raw) value = JSON.parse(raw) as WorkoutDrafts;
  } catch {
    value = EMPTY; // corrupt or blocked storage: start fresh
  }
  cache.set(workoutId, value);
  return value;
}

function write(workoutId: string, value: WorkoutDrafts) {
  cache.set(workoutId, value);
  try {
    window.localStorage.setItem(PREFIX + workoutId, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the drafts still work for this page view.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useWorkoutDrafts(workoutId: string): WorkoutDrafts {
  return useSyncExternalStore(
    subscribe,
    () => read(workoutId),
    () => EMPTY,
  );
}

export function setPlanned(workoutId: string, weId: string, rows: PlannedSet[], logged: number) {
  write(workoutId, { ...read(workoutId), [weId]: { logged, rows } });
}

export function clearDrafts(workoutId: string) {
  cache.delete(workoutId);
  try {
    window.localStorage.removeItem(PREFIX + workoutId);
  } catch {
    // ignore
  }
  listeners.forEach((l) => l());
}

let counter = 0;
export const newKey = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

// ─── Prefill ─────────────────────────────────────────────────────────────────

const working = (sets: SetDto[]) => sets.filter((s) => s.setType === "WORKING");

/**
 * Values for the set at `index` (0-based among all sets of the exercise):
 * the engine's suggestion first, then the previous row, then last time.
 * Bodyweight and timed sets start without added weight (the screen has no
 * field for it yet), so no hidden value is ever logged.
 */
export function prefill(
  exercise: ActiveWorkoutExerciseDto,
  index: number,
  previous: Pick<PlannedSet, "weightKg" | "reps" | "durationSeconds" | "distanceMeters"> | null,
): PlannedSet {
  const type = exercise.exercise.type;
  const suggestion = exercise.target?.suggestion;
  const last = working(exercise.lastTime?.sets ?? []);
  const lastSet = last[index] ?? last[last.length - 1];
  const at = <T>(list: T[] | undefined) =>
    list && list.length > 0 ? (list[index] ?? list[list.length - 1]) : undefined;

  const base: PlannedSet = {
    key: newKey(),
    setType: "WORKING",
    weightKg: null,
    reps: null,
    durationSeconds: null,
    distanceMeters: null,
    rpe: null,
  };

  switch (type) {
    case "WEIGHT_REPS":
      return {
        ...base,
        weightKg: suggestion?.suggestedWeightKg ?? previous?.weightKg ?? lastSet?.weightKg ?? null,
        reps:
          at(suggestion?.suggestedReps) ??
          previous?.reps ??
          lastSet?.reps ??
          exercise.target?.repMin ??
          null,
      };
    case "BODYWEIGHT_REPS":
      return {
        ...base,
        reps:
          at(suggestion?.suggestedReps) ??
          previous?.reps ??
          lastSet?.reps ??
          exercise.target?.repMin ??
          null,
      };
    case "DURATION":
      return {
        ...base,
        durationSeconds:
          at(suggestion?.suggestedDurationSeconds) ??
          previous?.durationSeconds ??
          lastSet?.durationSeconds ??
          exercise.target?.repMin ??
          30,
      };
    case "DISTANCE_TIME":
      return {
        ...base,
        distanceMeters: previous?.distanceMeters ?? lastSet?.distanceMeters ?? null,
        durationSeconds: previous?.durationSeconds ?? lastSet?.durationSeconds ?? null,
      };
  }
}

/**
 * The planned rows to show: the stored ones, or (first view) one per target
 * set that is not logged yet. Default keys are stable so React keeps rows.
 */
export function plannedFor(
  exercise: ActiveWorkoutExerciseDto,
  stored: StoredPlanned | undefined,
): PlannedSet[] {
  const logged = exercise.sets.length;
  if (stored && Array.isArray(stored.rows)) {
    const doneElsewhere = logged - stored.logged;
    return doneElsewhere > 0 ? stored.rows.slice(doneElsewhere) : stored.rows;
  }
  const count = Math.max(0, (exercise.target?.sets ?? 1) - logged);
  const rows: PlannedSet[] = [];
  for (let i = 0; i < count; i++) {
    const row = prefill(exercise, logged + i, rows[i - 1] ?? exercise.sets.at(-1) ?? null);
    rows.push({ ...row, key: `${exercise.id}-d${logged + i}` });
  }
  return rows;
}

/** On log out: no planned sets of this user stay on a shared device. */
export function clearAllDrafts() {
  cache.clear();
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key.startsWith(PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
  listeners.forEach((l) => l());
}
