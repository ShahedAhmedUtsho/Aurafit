/**
 * "Export my data": everything the user owns, as JSON, plus a CSV of every set.
 * Secrets never leave: no password hashes, sessions or tokens.
 */
import { prisma } from "../lib/prisma.js";
import { toLocalDate, todayIn } from "../utils/dates.js";
import { getMe } from "./me.service.js";
import { userTimeZone } from "./stats.service.js";

const num = (d: { toNumber(): number } | null) => d?.toNumber() ?? null;
const iso = (d: Date | null) => d?.toISOString() ?? null;

export async function exportJson(userId: string) {
  const [me, customExercises, routines, workouts, personalRecords, bodyWeight, securityEvents] =
    await Promise.all([
      getMe(userId),
      prisma.exercise.findMany({
        where: { ownerId: userId },
        orderBy: { name: "asc" },
        include: { muscles: { include: { muscleGroup: { select: { name: true } } } } },
      }),
      prisma.routine.findMany({
        where: { userId },
        orderBy: { position: "asc" },
        include: {
          exercises: {
            orderBy: { position: "asc" },
            include: { exercise: { select: { name: true } } },
          },
        },
      }),
      prisma.workout.findMany({
        where: { userId, status: { not: "DISCARDED" } },
        orderBy: { startedAt: "asc" },
        include: {
          exercises: {
            orderBy: { position: "asc" },
            include: {
              exercise: { select: { name: true, type: true } },
              sets: { orderBy: { position: "asc" } },
            },
          },
        },
      }),
      prisma.personalRecord.findMany({
        where: { userId },
        orderBy: { achievedAt: "asc" },
        include: { exercise: { select: { name: true } } },
      }),
      prisma.bodyWeightEntry.findMany({ where: { userId }, orderBy: { date: "asc" } }),
      prisma.securityEvent.findMany({
        where: { userId },
        orderBy: { createdAt: "asc" },
        select: { type: true, ip: true, userAgent: true, createdAt: true },
      }),
    ]);

  return {
    app: "AuraFit",
    version: 1,
    exportedAt: new Date().toISOString(),
    weightUnit: "kg",
    user: me.user,
    settings: me.settings,
    customExercises: customExercises.map((e) => ({
      id: e.id,
      name: e.name,
      type: e.type,
      equipment: e.equipment,
      instructions: e.instructions,
      archivedAt: iso(e.archivedAt),
      muscles: e.muscles.map((m) => ({ name: m.muscleGroup.name, role: m.role })),
    })),
    routines: routines.map((r) => ({
      id: r.id,
      name: r.name,
      notes: r.notes,
      archivedAt: iso(r.archivedAt),
      exercises: r.exercises.map((re) => ({
        exercise: re.exercise.name,
        exerciseId: re.exerciseId,
        targetSets: re.targetSets,
        repMin: re.repMin,
        repMax: re.repMax,
        incrementKg: re.incrementKg.toNumber(),
        restSeconds: re.restSeconds,
        notes: re.notes,
      })),
    })),
    workouts: workouts.map((w) => ({
      id: w.id,
      name: w.name,
      status: w.status,
      routineId: w.routineId,
      startedAt: w.startedAt.toISOString(),
      finishedAt: iso(w.finishedAt),
      notes: w.notes,
      exercises: w.exercises.map((we) => ({
        exercise: we.exercise.name,
        exerciseId: we.exerciseId,
        notes: we.notes,
        target: we.targetSnapshot,
        sets: we.sets.map((s) => ({
          id: s.id,
          setType: s.setType,
          weightKg: num(s.weightKg),
          reps: s.reps,
          durationSeconds: s.durationSeconds,
          distanceMeters: s.distanceMeters,
          rpe: num(s.rpe),
          completedAt: iso(s.completedAt),
        })),
      })),
    })),
    personalRecords: personalRecords.map((r) => ({
      exercise: r.exercise.name,
      exerciseId: r.exerciseId,
      type: r.type,
      value: r.value.toNumber(),
      weightKg: num(r.weightKg),
      previousValue: num(r.previousValue),
      setLogId: r.setLogId,
      achievedAt: r.achievedAt.toISOString(),
    })),
    bodyWeight: bodyWeight.map((b) => ({
      date: b.date.toISOString().slice(0, 10),
      weightKg: b.weightKg.toNumber(),
    })),
    securityEvents: securityEvents.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
  };
}

export const CSV_COLUMNS = [
  "date",
  "workout",
  "workout_id",
  "started_at",
  "exercise",
  "exercise_type",
  "set_number",
  "set_type",
  "weight_kg",
  "reps",
  "duration_seconds",
  "distance_meters",
  "rpe",
  "completed_at",
] as const;

/**
 * One CSV cell. Text that a spreadsheet would run as a formula (=, +, -, @)
 * gets a leading apostrophe, so a workout named "=HYPERLINK(...)" stays text.
 */
export function csvCell(value: string | number | null): string {
  if (value == null) return "";
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Every completed set of every finished workout, oldest first. Dates are in the user's timezone. */
export async function exportSetsCsv(userId: string): Promise<string> {
  const tz = await userTimeZone(userId);
  const workouts = await prisma.workout.findMany({
    where: { userId, status: "COMPLETED" },
    orderBy: { startedAt: "asc" },
    include: {
      exercises: {
        orderBy: { position: "asc" },
        include: {
          exercise: { select: { name: true, type: true } },
          sets: { where: { completedAt: { not: null } }, orderBy: { position: "asc" } },
        },
      },
    },
  });

  const lines = [CSV_COLUMNS.join(",")];
  for (const w of workouts) {
    for (const we of w.exercises) {
      we.sets.forEach((s, i) => {
        const row = [
          toLocalDate(w.startedAt, tz),
          w.name,
          w.id,
          w.startedAt.toISOString(),
          we.exercise.name,
          we.exercise.type,
          i + 1,
          s.setType,
          num(s.weightKg),
          s.reps,
          s.durationSeconds,
          s.distanceMeters,
          num(s.rpe),
          iso(s.completedAt),
        ];
        lines.push(row.map(csvCell).join(","));
      });
    }
  }
  return `${lines.join("\r\n")}\r\n`;
}

export async function exportFileName(userId: string, extension: "json" | "csv") {
  return `aurafit-export-${todayIn(await userTimeZone(userId))}.${extension}`;
}
