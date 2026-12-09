import {
  WORKOUT_EXERCISE_MAX_SETS,
  WORKOUT_MAX_EXERCISES,
  type ActiveWorkoutDto,
  type ActiveWorkoutExerciseDto,
  type Equipment,
  type ExerciseType,
  type FieldError,
  type FinishWorkoutDto,
  type LastTimeDto,
  type NewPersonalRecordDto,
  type SetCreateInput,
  type SetDto,
  type SetSavedDto,
  type SetUpdateInput,
  type TargetSnapshot,
  type WorkoutDetailDto,
  type WorkoutDto,
  type WorkoutExerciseAddInput,
  type WorkoutExerciseDto,
  type WorkoutListItemDto,
  type WorkoutListQuery,
  type WorkoutStartInput,
  type WorkoutSummaryDto,
  type WorkoutUpdateInput,
} from "@aurafit/shared";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { buildPaginationMeta, toSkipTake } from "../utils/pagination.js";
import { visibleTo } from "./exercise.service.js";
import { detectLiveRecords, recomputePersonalRecords } from "./personalRecord.service.js";
import { round2, suggestNext, type EngineSession } from "./progression.service.js";

type Db = Prisma.TransactionClient | typeof prisma;

// ─── Loading and mapping ─────────────────────────────────────────────────────

export const setInclude = {
  // Only records the set actually broke; first-time baselines are not shown.
  personalRecords: { where: { previousValue: { not: null } }, select: { type: true } },
} satisfies Prisma.SetLogInclude;

const workoutInclude = {
  exercises: {
    orderBy: { position: "asc" },
    include: {
      exercise: { select: { id: true, name: true, type: true, equipment: true } },
      sets: { orderBy: { position: "asc" }, include: setInclude },
    },
  },
} satisfies Prisma.WorkoutInclude;

type WorkoutRow = Prisma.WorkoutGetPayload<{ include: typeof workoutInclude }>;
type WorkoutExerciseRow = WorkoutRow["exercises"][number];
type SetRow = Prisma.SetLogGetPayload<{ include: typeof setInclude }>;

export function toSetDto(s: SetRow): SetDto {
  return {
    id: s.id,
    position: s.position,
    setType: s.setType,
    weightKg: s.weightKg?.toNumber() ?? null,
    reps: s.reps,
    durationSeconds: s.durationSeconds,
    distanceMeters: s.distanceMeters,
    rpe: s.rpe?.toNumber() ?? null,
    completedAt: s.completedAt?.toISOString() ?? null,
    personalRecords: s.personalRecords.map((r) => r.type),
  };
}

/** Snapshots are written only by this service, so the shape is known. */
function readSnapshot(json: Prisma.JsonValue | null): TargetSnapshot | null {
  if (json == null || typeof json !== "object" || Array.isArray(json)) return null;
  return json as unknown as TargetSnapshot;
}

function toWorkoutExerciseDto(we: WorkoutExerciseRow): WorkoutExerciseDto {
  return {
    id: we.id,
    position: we.position,
    notes: we.notes,
    exercise: we.exercise,
    target: readSnapshot(we.targetSnapshot),
    sets: we.sets.map(toSetDto),
  };
}

function toWorkoutDto(w: WorkoutRow): WorkoutDto {
  return {
    id: w.id,
    name: w.name,
    notes: w.notes,
    status: w.status,
    routineId: w.routineId,
    startedAt: w.startedAt.toISOString(),
    finishedAt: w.finishedAt?.toISOString() ?? null,
    exercises: w.exercises.map(toWorkoutExerciseDto),
  };
}

/** Totals for a workout. Volume counts working and drop sets; warm-ups are excluded. */
export function summarize(w: WorkoutDto): WorkoutSummaryDto {
  let setCount = 0;
  let warmupSetCount = 0;
  let totalVolumeKg = 0;
  let personalRecordCount = 0;
  let exerciseCount = 0;

  for (const we of w.exercises) {
    const done = we.sets.filter((s) => s.completedAt != null);
    if (done.length > 0) exerciseCount += 1;
    for (const s of done) {
      personalRecordCount += s.personalRecords.length;
      if (s.setType === "WARMUP") {
        warmupSetCount += 1;
        continue;
      }
      setCount += 1;
      if (s.weightKg != null && s.reps != null) totalVolumeKg += s.weightKg * s.reps;
    }
  }

  const durationSeconds = w.finishedAt
    ? Math.max(0, Math.round((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 1000))
    : null;
  return {
    durationSeconds,
    exerciseCount,
    setCount,
    warmupSetCount,
    totalVolumeKg: round2(totalVolumeKg),
    personalRecordCount,
  };
}

const workoutNotFound = () => AppError.notFound("Workout not found");

/**
 * Every workout query is scoped to its owner; another user's workout is "not
 * found". Discarded workouts are gone as far as the API is concerned.
 */
async function findOwnWorkout(db: Db, userId: string, id: string) {
  const workout = await db.workout.findFirst({
    where: { id, userId, status: { not: "DISCARDED" } },
    include: workoutInclude,
  });
  if (!workout) throw workoutNotFound();
  return workout;
}

async function loadWorkoutDto(db: Db, userId: string, id: string) {
  return toWorkoutDto(await findOwnWorkout(db, userId, id));
}

function unprocessable(message: string, errors?: FieldError[]) {
  return new AppError(422, message, errors);
}

// ─── History, targets and suggestions ────────────────────────────────────────

interface PastSession {
  workoutId: string;
  startedAt: Date;
  snapshot: TargetSnapshot | null;
  sets: SetRow[];
}

/** Enough rows to find the last 2 sessions with working sets (rule 5 needs 2). */
const HISTORY_ROWS_PER_EXERCISE = 8;

/**
 * The user's most recent completed sessions of each exercise, newest first.
 * Two queries for any number of exercises (not two per exercise): the row ids,
 * picked per exercise with a window function, then the rows with their sets.
 */
async function loadHistories(
  db: Db,
  userId: string,
  exerciseIds: string[],
  excludeWorkoutId?: string,
): Promise<Map<string, PastSession[]>> {
  const result = new Map<string, PastSession[]>();
  if (exerciseIds.length === 0) return result;

  const picked = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM (
      SELECT we.id,
             ROW_NUMBER() OVER (
               PARTITION BY we."exerciseId" ORDER BY w."startedAt" DESC, we.position ASC
             ) AS rn
        FROM "WorkoutExercise" we
        JOIN "Workout" w ON w.id = we."workoutId"
       WHERE w."userId" = ${userId}
         AND w.status = 'COMPLETED'
         AND we."exerciseId" IN (${Prisma.join(exerciseIds)})
         ${excludeWorkoutId ? Prisma.sql`AND w.id <> ${excludeWorkoutId}` : Prisma.empty}
    ) ranked
    WHERE rn <= ${HISTORY_ROWS_PER_EXERCISE}`;
  if (picked.length === 0) return result;

  const rows = await db.workoutExercise.findMany({
    where: { id: { in: picked.map((p) => p.id) }, workout: { userId } },
    orderBy: [{ workout: { startedAt: "desc" } }, { position: "asc" }],
    select: {
      exerciseId: true,
      targetSnapshot: true,
      workout: { select: { id: true, startedAt: true } },
      sets: {
        where: { completedAt: { not: null } },
        orderBy: { position: "asc" },
        include: setInclude,
      },
    },
  });

  for (const row of rows) {
    const sessions = result.get(row.exerciseId) ?? [];
    result.set(row.exerciseId, sessions);
    const current = sessions[sessions.length - 1];
    if (current?.workoutId === row.workout.id) {
      current.sets.push(...row.sets);
      continue;
    }
    sessions.push({
      workoutId: row.workout.id,
      startedAt: row.workout.startedAt,
      snapshot: readSnapshot(row.targetSnapshot),
      sets: [...row.sets],
    });
  }
  for (const [id, sessions] of result) {
    result.set(
      id,
      sessions.filter((s) => s.sets.length > 0),
    );
  }
  return result;
}

/** The user's most recent completed sessions of one exercise, newest first. */
async function loadHistory(
  db: Db,
  userId: string,
  exerciseId: string,
  excludeWorkoutId?: string,
): Promise<PastSession[]> {
  const histories = await loadHistories(db, userId, [exerciseId], excludeWorkoutId);
  return histories.get(exerciseId) ?? [];
}

function toEngineSession(session: PastSession): EngineSession {
  return {
    targetDurationSeconds: session.snapshot?.suggestion.suggestedDurationSeconds[0] ?? null,
    sets: session.sets.map((s) => ({
      setType: s.setType,
      weightKg: s.weightKg?.toNumber() ?? null,
      reps: s.reps,
      durationSeconds: s.durationSeconds,
      rpe: s.rpe?.toNumber() ?? null,
      completed: s.completedAt != null,
    })),
  };
}

function toLastTime(session: PastSession | undefined): LastTimeDto | null {
  if (!session) return null;
  return {
    workoutId: session.workoutId,
    date: session.startedAt.toISOString(),
    sets: session.sets.map(toSetDto),
  };
}

interface Settings {
  defaultIncrementKg: number;
  defaultRestSeconds: number;
}

async function loadSettings(db: Db, userId: string): Promise<Settings> {
  const settings = await db.userSettings.findUnique({ where: { userId } });
  return {
    defaultIncrementKg: settings?.defaultIncrementKg.toNumber() ?? 2.5,
    defaultRestSeconds: settings?.defaultRestSeconds ?? 120,
  };
}

/** Typical plate or dumbbell jump when no routine says otherwise. */
function defaultIncrement(equipment: Equipment, settings: Settings) {
  if (equipment === "DUMBBELL") return 2;
  if (equipment === "KETTLEBELL") return 4;
  return settings.defaultIncrementKg;
}

type Targets = Omit<TargetSnapshot, "suggestion">;

interface ExerciseInfo {
  id: string;
  type: ExerciseType;
  equipment: Equipment;
}

/**
 * Targets for an exercise added on the fly: from the user's own routine that
 * has it, else from the last time it was logged, else sensible defaults.
 */
async function adHocTargets(
  db: Db,
  userId: string,
  exercise: ExerciseInfo,
  history: PastSession[],
  settings: Settings,
): Promise<Targets> {
  const fromRoutine = await db.routineExercise.findFirst({
    where: { exerciseId: exercise.id, routine: { userId, archivedAt: null } },
    orderBy: [{ routine: { updatedAt: "desc" } }, { position: "asc" }],
  });
  if (fromRoutine) return { ...routineTargets(fromRoutine), source: "routine" };

  const previous = history.find((s) => s.snapshot)?.snapshot;
  if (previous) {
    const { suggestion: _suggestion, ...targets } = previous;
    return { ...targets, notes: null, source: "history" };
  }

  const timed = exercise.type === "DURATION";
  return {
    sets: 3,
    // For timed exercises the rep range is read as seconds.
    repMin: timed ? 30 : 8,
    repMax: timed ? 60 : 12,
    incrementKg: defaultIncrement(exercise.equipment, settings),
    restSeconds: settings.defaultRestSeconds,
    notes: null,
    source: "default",
  };
}

function routineTargets(re: {
  targetSets: number;
  repMin: number;
  repMax: number;
  incrementKg: Prisma.Decimal;
  restSeconds: number;
  notes: string | null;
}): Omit<Targets, "source"> {
  return {
    sets: re.targetSets,
    repMin: re.repMin,
    repMax: re.repMax,
    incrementKg: re.incrementKg.toNumber(),
    restSeconds: re.restSeconds,
    notes: re.notes,
  };
}

function snapshotFor(
  exercise: ExerciseInfo,
  targets: Targets,
  history: PastSession[],
): TargetSnapshot {
  return {
    ...targets,
    suggestion: suggestNext({
      type: exercise.type,
      targets,
      history: history.map(toEngineSession),
    }),
  };
}

const asJson = (snapshot: TargetSnapshot) => snapshot as unknown as Prisma.InputJsonValue;

// ─── Start, active, finish, discard ──────────────────────────────────────────

async function findActiveId(userId: string) {
  const active = await prisma.workout.findFirst({
    where: { userId, status: "IN_PROGRESS" },
    select: { id: true },
  });
  return active?.id ?? null;
}

/**
 * Starts a workout, or returns the one already in progress (a user has at most
 * one; the database enforces it). `created` tells the caller which happened.
 */
export async function startWorkout(
  userId: string,
  input: WorkoutStartInput,
): Promise<{ workout: ActiveWorkoutDto; created: boolean }> {
  const existing = await findActiveId(userId);
  if (existing) return { workout: (await getActiveWorkout(userId))!, created: false };

  const routine = input.routineId
    ? await prisma.routine.findFirst({
        where: { id: input.routineId, userId, archivedAt: null },
        include: {
          exercises: {
            orderBy: { position: "asc" },
            include: { exercise: { select: { id: true, type: true, equipment: true } } },
          },
        },
      })
    : null;
  if (input.routineId && !routine) throw AppError.notFound("Routine not found");

  // Copy the routine's targets now: editing the routine later never changes this workout.
  const routineExercises = routine?.exercises ?? [];
  const histories = await loadHistories(
    prisma,
    userId,
    routineExercises.map((re) => re.exerciseId),
  );
  const exercises = routineExercises.map((re, position) => {
    const targets: Targets = { ...routineTargets(re), source: "routine" };
    const history = histories.get(re.exerciseId) ?? [];
    return {
      exerciseId: re.exerciseId,
      position,
      targetSnapshot: asJson(snapshotFor(re.exercise, targets, history)),
    };
  });

  try {
    await prisma.workout.create({
      data: {
        userId,
        routineId: routine?.id ?? null,
        name: input.name ?? routine?.name ?? "Workout",
        exercises: { create: exercises },
      },
    });
  } catch (err) {
    // Two starts at the same moment: the other one won, so return it.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const active = await getActiveWorkout(userId);
      if (active) return { workout: active, created: false };
    }
    throw err;
  }
  return { workout: (await getActiveWorkout(userId))!, created: true };
}

/** The workout in progress with "last time" for each exercise, or null. */
export async function getActiveWorkout(userId: string): Promise<ActiveWorkoutDto | null> {
  const id = await findActiveId(userId);
  if (!id) return null;
  const workout = await loadWorkoutDto(prisma, userId, id);
  const histories = await loadHistories(
    prisma,
    userId,
    workout.exercises.map((we) => we.exercise.id),
    id,
  );
  return {
    ...workout,
    exercises: workout.exercises.map((we): ActiveWorkoutExerciseDto => ({
      ...we,
      lastTime: toLastTime(histories.get(we.exercise.id)?.[0]),
    })),
  };
}

async function newRecordsOfWorkout(db: Db, userId: string, workoutId: string) {
  const rows = await db.personalRecord.findMany({
    where: { userId, previousValue: { not: null }, setLog: { workoutExercise: { workoutId } } },
    include: { exercise: { select: { name: true } } },
    orderBy: [{ achievedAt: "asc" }, { type: "asc" }],
  });
  return rows.map((r): NewPersonalRecordDto => ({
    exerciseId: r.exerciseId,
    exerciseName: r.exercise.name,
    type: r.type,
    value: r.value.toNumber(),
    weightKg: r.weightKg?.toNumber() ?? null,
    previousValue: r.previousValue!.toNumber(),
    setLogId: r.setLogId,
  }));
}

/**
 * Finishes the workout in one transaction: drops sets that were never done and
 * exercises left empty, marks it COMPLETED, and rebuilds the records of every
 * exercise in it.
 */
export async function finishWorkout(userId: string, id: string): Promise<FinishWorkoutDto> {
  return prisma.$transaction(async (tx) => {
    // The status check and the change are one statement, so finishing twice
    // at the same moment cannot both succeed.
    const { count } = await tx.workout.updateMany({
      where: { id, userId, status: "IN_PROGRESS" },
      data: { status: "COMPLETED", finishedAt: new Date() },
    });
    if (count === 0) {
      const other = await tx.workout.findFirst({
        where: { id, userId, status: "COMPLETED" },
        select: { id: true },
      });
      throw other ? AppError.conflict("This workout is already finished") : workoutNotFound();
    }

    await tx.setLog.deleteMany({
      where: { completedAt: null, workoutExercise: { workoutId: id } },
    });
    await tx.workoutExercise.deleteMany({ where: { workoutId: id, sets: { none: {} } } });

    const remaining = await tx.workoutExercise.findMany({
      where: { workoutId: id },
      orderBy: { position: "asc" },
      select: { id: true, exerciseId: true },
    });
    if (remaining.length === 0) {
      // Rolls the whole transaction back: nothing is changed.
      throw unprocessable("Log at least one set before finishing, or discard the workout.");
    }
    await renumberExercises(
      tx,
      remaining.map((we) => we.id),
    );
    await recomputePersonalRecords(
      tx,
      userId,
      remaining.map((we) => we.exerciseId),
    );

    const workout = await loadWorkoutDto(tx, userId, id);
    return {
      workout,
      summary: summarize(workout),
      newPersonalRecords: await newRecordsOfWorkout(tx, userId, id),
    };
  });
}

/** Throws the workout in progress away. It no longer appears anywhere. */
export async function discardWorkout(userId: string, id: string) {
  const { count } = await prisma.workout.updateMany({
    where: { id, userId, status: "IN_PROGRESS" },
    data: { status: "DISCARDED", finishedAt: new Date() },
  });
  if (count === 0) {
    const exists = await prisma.workout.findFirst({
      where: { id, userId, status: "COMPLETED" },
      select: { id: true },
    });
    throw exists
      ? AppError.conflict("Only a workout in progress can be discarded. Delete it instead.")
      : workoutNotFound();
  }
}

// ─── History: list, get, edit, delete ────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;
const isDateOnly = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

export async function listWorkouts(userId: string, query: WorkoutListQuery) {
  const startedAt: Prisma.DateTimeFilter = {};
  if (query.from) startedAt.gte = new Date(query.from);
  if (query.to) {
    // A plain date means the whole day.
    if (isDateOnly(query.to)) startedAt.lt = new Date(Date.parse(query.to) + DAY_MS);
    else startedAt.lte = new Date(query.to);
  }
  const where: Prisma.WorkoutWhereInput = {
    userId,
    status: "COMPLETED",
    ...(query.from || query.to ? { startedAt } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.workout.findMany({
      where,
      include: workoutInclude,
      orderBy: [{ startedAt: "desc" }, { id: "asc" }],
      ...toSkipTake(query),
    }),
    prisma.workout.count({ where }),
  ]);

  const items = rows.map((row): WorkoutListItemDto => {
    const dto = toWorkoutDto(row);
    return {
      id: dto.id,
      name: dto.name,
      status: dto.status,
      routineId: dto.routineId,
      startedAt: dto.startedAt,
      finishedAt: dto.finishedAt,
      summary: summarize(dto),
    };
  });
  return { items, meta: buildPaginationMeta(query, total) };
}

export async function getWorkout(userId: string, id: string): Promise<WorkoutDetailDto> {
  const workout = await loadWorkoutDto(prisma, userId, id);
  return { ...workout, summary: summarize(workout) };
}

/** Name and notes of any workout; start and finish times can be corrected too. */
export async function updateWorkout(
  userId: string,
  id: string,
  input: WorkoutUpdateInput,
): Promise<WorkoutDetailDto> {
  return prisma.$transaction(async (tx) => {
    const workout = await findOwnWorkout(tx, userId, id);
    const startedAt = input.startedAt ? new Date(input.startedAt) : workout.startedAt;
    const finishedAt = input.finishedAt ? new Date(input.finishedAt) : workout.finishedAt;

    const errors: FieldError[] = [];
    if (input.finishedAt && workout.status !== "COMPLETED") {
      errors.push({
        field: "body.finishedAt",
        message: "Only a finished workout has a finish time",
      });
    }
    if (startedAt.getTime() > Date.now() + 5 * 60 * 1000) {
      errors.push({ field: "body.startedAt", message: "Start time cannot be in the future" });
    }
    if (finishedAt && finishedAt < startedAt) {
      errors.push({
        field: "body.finishedAt",
        message: "Finish time must be after the start time",
      });
    }
    if (errors.length > 0) throw unprocessable("Validation failed", errors);

    await tx.workout.update({
      where: { id: workout.id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.notes !== undefined && { notes: input.notes }),
        ...(input.startedAt !== undefined && { startedAt }),
        ...(input.finishedAt !== undefined && { finishedAt }),
      },
    });

    // Records depend on the order of workouts, which the start time decides.
    if (input.startedAt && workout.status === "COMPLETED") {
      await recomputePersonalRecords(
        tx,
        userId,
        workout.exercises.map((we) => we.exerciseId),
      );
    }
    const dto = await loadWorkoutDto(tx, userId, id);
    return { ...dto, summary: summarize(dto) };
  });
}

/** Deletes a workout for good and rebuilds the records it may have held. */
export async function deleteWorkout(userId: string, id: string) {
  await prisma.$transaction(async (tx) => {
    const workout = await tx.workout.findFirst({
      where: { id, userId },
      select: { id: true, status: true, exercises: { select: { exerciseId: true } } },
    });
    if (!workout) throw workoutNotFound();
    await tx.workout.delete({ where: { id: workout.id } });
    if (workout.status === "COMPLETED") {
      await recomputePersonalRecords(
        tx,
        userId,
        workout.exercises.map((we) => we.exerciseId),
      );
    }
  });
}

// ─── Exercises in a workout ──────────────────────────────────────────────────

async function renumberExercises(db: Db, orderedIds: string[]) {
  await Promise.all(
    orderedIds.map((weId, position) =>
      db.workoutExercise.update({ where: { id: weId }, data: { position } }),
    ),
  );
}

async function findOwnWorkoutExercise(db: Db, userId: string, workoutId: string, weId: string) {
  const we = await db.workoutExercise.findFirst({
    where: { id: weId, workoutId, workout: { userId, status: { not: "DISCARDED" } } },
    include: {
      exercise: { select: { id: true, name: true, type: true, equipment: true } },
      workout: { select: { id: true, status: true } },
    },
  });
  if (!we) throw AppError.notFound("Exercise not found in this workout");
  return we;
}

export async function addWorkoutExercise(
  userId: string,
  workoutId: string,
  input: WorkoutExerciseAddInput,
): Promise<ActiveWorkoutExerciseDto> {
  const workout = await findOwnWorkout(prisma, userId, workoutId);
  if (workout.exercises.length >= WORKOUT_MAX_EXERCISES) {
    throw unprocessable(`A workout can have at most ${WORKOUT_MAX_EXERCISES} exercises`);
  }

  const exercise = await prisma.exercise.findFirst({
    where: { id: input.exerciseId, ...visibleTo(userId) },
    select: { id: true, type: true, equipment: true, archivedAt: true },
  });
  if (!exercise) throw AppError.notFound("Exercise not found");
  if (exercise.archivedAt) {
    throw unprocessable("Validation failed", [
      { field: "body.exerciseId", message: "This exercise is archived" },
    ]);
  }

  const [history, settings] = await Promise.all([
    loadHistory(prisma, userId, exercise.id, workout.id),
    loadSettings(prisma, userId),
  ]);
  const targets = await adHocTargets(prisma, userId, exercise, history, settings);
  const last = workout.exercises[workout.exercises.length - 1];

  const created = await prisma.workoutExercise.create({
    data: {
      workoutId: workout.id,
      exerciseId: exercise.id,
      position: (last?.position ?? -1) + 1,
      notes: input.notes ?? null,
      targetSnapshot: asJson(snapshotFor(exercise, targets, history)),
    },
    include: workoutInclude.exercises.include,
  });
  return { ...toWorkoutExerciseDto(created), lastTime: toLastTime(history[0]) };
}

export async function updateWorkoutExercise(
  userId: string,
  workoutId: string,
  weId: string,
  notes: string | null,
): Promise<WorkoutExerciseDto> {
  const we = await findOwnWorkoutExercise(prisma, userId, workoutId, weId);
  const updated = await prisma.workoutExercise.update({
    where: { id: we.id },
    data: { notes },
    include: workoutInclude.exercises.include,
  });
  return toWorkoutExerciseDto(updated);
}

export async function removeWorkoutExercise(userId: string, workoutId: string, weId: string) {
  await prisma.$transaction(async (tx) => {
    const we = await findOwnWorkoutExercise(tx, userId, workoutId, weId);
    await tx.workoutExercise.delete({ where: { id: we.id } });
    const rest = await tx.workoutExercise.findMany({
      where: { workoutId },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    await renumberExercises(
      tx,
      rest.map((r) => r.id),
    );
    if (we.workout.status === "COMPLETED") {
      await recomputePersonalRecords(tx, userId, [we.exerciseId]);
    }
  });
}

/** Sets the order of the exercises. The list must name every exercise of the workout once. */
export async function reorderWorkoutExercises(
  userId: string,
  workoutId: string,
  orderedIds: string[],
): Promise<WorkoutDto> {
  return prisma.$transaction(async (tx) => {
    const workout = await findOwnWorkout(tx, userId, workoutId);
    const current = new Set(workout.exercises.map((we) => we.id));
    const given = new Set(orderedIds);
    if (
      given.size !== orderedIds.length ||
      given.size !== current.size ||
      orderedIds.some((weId) => !current.has(weId))
    ) {
      throw unprocessable("Validation failed", [
        {
          field: "body.workoutExerciseIds",
          message: "List every exercise of this workout exactly once",
        },
      ]);
    }
    await renumberExercises(tx, orderedIds);
    // Records only depend on set order inside an exercise, so nothing to rebuild.
    return loadWorkoutDto(tx, userId, workoutId);
  });
}

// ─── Sets ────────────────────────────────────────────────────────────────────

interface SetValues {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rpe: number | null;
  completed: boolean;
}

const FIELDS_BY_TYPE: Record<ExerciseType, ReadonlyArray<keyof SetValues>> = {
  WEIGHT_REPS: ["weightKg", "reps", "rpe"],
  // weightKg is added load (belt or vest).
  BODYWEIGHT_REPS: ["weightKg", "reps", "rpe"],
  // weightKg for weighted holds (a plate on the back).
  DURATION: ["durationSeconds", "weightKg", "rpe"],
  DISTANCE_TIME: ["distanceMeters", "durationSeconds", "rpe"],
};

const TYPE_NAMES: Record<ExerciseType, string> = {
  WEIGHT_REPS: "weight and reps",
  BODYWEIGHT_REPS: "bodyweight",
  DURATION: "timed",
  DISTANCE_TIME: "cardio",
};

/** What a set needs depends on the exercise: e.g. a completed bench press set needs weight and reps. */
function checkSetValues(we: OwnWorkoutExercise, values: SetValues) {
  const type = we.exercise.type;
  const errors: FieldError[] = [];
  if (!values.completed && we.workout.status === "COMPLETED") {
    errors.push({
      field: "body.completed",
      message: "Sets in a finished workout must be completed",
    });
  }
  const allowed = FIELDS_BY_TYPE[type];
  for (const field of ["weightKg", "reps", "durationSeconds", "distanceMeters"] as const) {
    if (values[field] != null && !allowed.includes(field)) {
      errors.push({
        field: `body.${field}`,
        message: `Not used for ${TYPE_NAMES[type]} exercises`,
      });
    }
  }

  if (values.completed) {
    const required = (field: keyof SetValues, message: string) => {
      if (values[field] == null) errors.push({ field: `body.${field}`, message });
    };
    switch (type) {
      case "WEIGHT_REPS":
        required("weightKg", "Weight is required");
        required("reps", "Reps are required");
        break;
      case "BODYWEIGHT_REPS":
        required("reps", "Reps are required");
        break;
      case "DURATION":
        required("durationSeconds", "Time is required");
        break;
      case "DISTANCE_TIME":
        if (values.distanceMeters == null && values.durationSeconds == null) {
          errors.push({ field: "body.distanceMeters", message: "Enter a distance or a time" });
        }
        break;
    }
  }
  if (errors.length > 0) throw unprocessable("Validation failed", errors);
}

type OwnWorkoutExercise = Awaited<ReturnType<typeof findOwnWorkoutExercise>>;

/**
 * After a set changes: in a finished workout the records are rebuilt; in a
 * workout in progress the set is checked live against the user's records.
 */
async function afterSetSaved(
  tx: Prisma.TransactionClient,
  userId: string,
  we: OwnWorkoutExercise,
  setId: string,
): Promise<SetSavedDto> {
  let set = await tx.setLog.findUniqueOrThrow({ where: { id: setId }, include: setInclude });
  let records: Array<Pick<NewPersonalRecordDto, "type" | "value" | "weightKg" | "previousValue">>;

  if (we.workout.status === "COMPLETED") {
    await recomputePersonalRecords(tx, userId, [we.exerciseId]);
    set = await tx.setLog.findUniqueOrThrow({ where: { id: setId }, include: setInclude });
    const stored = await tx.personalRecord.findMany({
      where: { setLogId: setId, previousValue: { not: null } },
    });
    records = stored.map((r) => ({
      type: r.type,
      value: r.value.toNumber(),
      weightKg: r.weightKg?.toNumber() ?? null,
      previousValue: r.previousValue!.toNumber(),
    }));
  } else {
    records = (await detectLiveRecords(tx, userId, we.exercise, we.workout.id, set)).map((r) => ({
      type: r.type,
      value: r.value,
      weightKg: r.weightKg,
      previousValue: r.previousValue!,
    }));
  }

  return {
    set: toSetDto(set),
    newPersonalRecords: records.map((r) => ({
      ...r,
      exerciseId: we.exercise.id,
      exerciseName: we.exercise.name,
      setLogId: setId,
    })),
  };
}

export async function addSet(
  userId: string,
  workoutId: string,
  weId: string,
  input: SetCreateInput,
): Promise<SetSavedDto> {
  return prisma.$transaction(async (tx) => {
    const we = await findOwnWorkoutExercise(tx, userId, workoutId, weId);
    const values: SetValues = {
      weightKg: input.weightKg ?? null,
      reps: input.reps ?? null,
      durationSeconds: input.durationSeconds ?? null,
      distanceMeters: input.distanceMeters ?? null,
      rpe: input.rpe ?? null,
      completed: input.completed,
    };
    checkSetValues(we, values);

    const last = await tx.setLog.findFirst({
      where: { workoutExerciseId: we.id },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    if (last && last.position + 1 >= WORKOUT_EXERCISE_MAX_SETS) {
      throw unprocessable(`An exercise can have at most ${WORKOUT_EXERCISE_MAX_SETS} sets`);
    }

    const created = await tx.setLog.create({
      data: {
        workoutExerciseId: we.id,
        position: (last?.position ?? -1) + 1,
        setType: input.setType,
        weightKg: values.weightKg,
        reps: values.reps,
        durationSeconds: values.durationSeconds,
        distanceMeters: values.distanceMeters,
        rpe: values.rpe,
        completedAt: values.completed ? new Date() : null,
      },
    });
    return afterSetSaved(tx, userId, we, created.id);
  });
}

async function findOwnSet(
  tx: Prisma.TransactionClient,
  userId: string,
  workoutId: string,
  weId: string,
  setId: string,
) {
  const we = await findOwnWorkoutExercise(tx, userId, workoutId, weId);
  const set = await tx.setLog.findFirst({ where: { id: setId, workoutExerciseId: we.id } });
  if (!set) throw AppError.notFound("Set not found");
  return { we, set };
}

export async function updateSet(
  userId: string,
  workoutId: string,
  weId: string,
  setId: string,
  input: SetUpdateInput,
): Promise<SetSavedDto> {
  return prisma.$transaction(async (tx) => {
    const { we, set } = await findOwnSet(tx, userId, workoutId, weId, setId);
    const values: SetValues = {
      weightKg: input.weightKg !== undefined ? input.weightKg : (set.weightKg?.toNumber() ?? null),
      reps: input.reps !== undefined ? input.reps : set.reps,
      durationSeconds:
        input.durationSeconds !== undefined ? input.durationSeconds : set.durationSeconds,
      distanceMeters:
        input.distanceMeters !== undefined ? input.distanceMeters : set.distanceMeters,
      rpe: input.rpe !== undefined ? input.rpe : (set.rpe?.toNumber() ?? null),
      completed: input.completed ?? set.completedAt != null,
    };
    checkSetValues(we, values);

    await tx.setLog.update({
      where: { id: set.id },
      data: {
        ...(input.setType !== undefined && { setType: input.setType }),
        weightKg: values.weightKg,
        reps: values.reps,
        durationSeconds: values.durationSeconds,
        distanceMeters: values.distanceMeters,
        rpe: values.rpe,
        // Keep the original time when a done set is edited.
        completedAt: values.completed ? (set.completedAt ?? new Date()) : null,
      },
    });
    return afterSetSaved(tx, userId, we, set.id);
  });
}

export async function deleteSet(userId: string, workoutId: string, weId: string, setId: string) {
  await prisma.$transaction(async (tx) => {
    const { we, set } = await findOwnSet(tx, userId, workoutId, weId, setId);
    await tx.setLog.delete({ where: { id: set.id } });
    const rest = await tx.setLog.findMany({
      where: { workoutExerciseId: we.id },
      orderBy: { position: "asc" },
      select: { id: true },
    });
    await Promise.all(
      rest.map((s, position) => tx.setLog.update({ where: { id: s.id }, data: { position } })),
    );
    if (we.workout.status === "COMPLETED") {
      await recomputePersonalRecords(tx, userId, [we.exerciseId]);
    }
  });
}
