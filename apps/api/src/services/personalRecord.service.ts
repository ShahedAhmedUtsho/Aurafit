import type { ExerciseType } from "@aurafit/shared";
import type { Prisma } from "../generated/prisma/client.js";
import {
  addToBests,
  bestsFromRecords,
  buildPersonalRecordHistory,
  detectPersonalRecords,
  recordCandidates,
  type PrRecord,
  type PrSet,
} from "./progression.service.js";

type Db = Prisma.TransactionClient;

interface SetRow {
  id: string;
  setType: PrSet["setType"];
  weightKg: Prisma.Decimal | null;
  reps: number | null;
  completedAt: Date | null;
}

export function toPrSet(s: SetRow): PrSet {
  return {
    setLogId: s.id,
    setType: s.setType,
    weightKg: s.weightKg?.toNumber() ?? null,
    reps: s.reps,
    completed: s.completedAt != null,
  };
}

/**
 * Rebuilds every PersonalRecord of these exercises for one user from their
 * completed workouts. Run inside the transaction that changed the history
 * (finish, edit or delete), so records and sets never disagree.
 */
export async function recomputePersonalRecords(db: Db, userId: string, exerciseIds: string[]) {
  const ids = [...new Set(exerciseIds)];
  if (ids.length === 0) return;

  // Two requests rebuilding the same user's records at once would interleave
  // delete and insert; this lock (released at commit) makes them take turns.
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;

  const exercises = await db.exercise.findMany({
    where: { id: { in: ids } },
    select: { id: true, type: true },
  });

  for (const exercise of exercises) {
    await db.personalRecord.deleteMany({ where: { userId, exerciseId: exercise.id } });

    const logged = await db.workoutExercise.findMany({
      where: { exerciseId: exercise.id, workout: { userId, status: "COMPLETED" } },
      orderBy: [{ workout: { startedAt: "asc" } }, { position: "asc" }],
      select: {
        workout: { select: { id: true, startedAt: true, finishedAt: true } },
        sets: { orderBy: { position: "asc" } },
      },
    });

    // One session per workout (an exercise can appear twice in one workout).
    const sessions: { workout: (typeof logged)[number]["workout"]; sets: SetRow[] }[] = [];
    for (const we of logged) {
      const current = sessions[sessions.length - 1];
      if (current?.workout.id === we.workout.id) current.sets.push(...we.sets);
      else sessions.push({ workout: we.workout, sets: [...we.sets] });
    }

    const records = buildPersonalRecordHistory(
      exercise.type,
      sessions.map((s) => ({ sets: s.sets.map(toPrSet) })),
    );
    if (records.length === 0) continue;

    const completedAt = new Map(
      sessions.flatMap((s) => s.sets.map((set) => [set.id, set.completedAt])),
    );
    await db.personalRecord.createMany({
      data: records.map((r) => {
        const { workout } = sessions[r.sessionIndex]!;
        return {
          userId,
          exerciseId: exercise.id,
          type: r.type,
          value: r.value,
          weightKg: r.weightKg,
          previousValue: r.previousValue,
          setLogId: r.setLogId,
          achievedAt: completedAt.get(r.setLogId) ?? workout.finishedAt ?? workout.startedAt,
        };
      }),
    });
  }
}

/**
 * Records one set just logged in a workout in progress would break, compared
 * with the stored records (completed workouts) and the other sets of this workout.
 */
export async function detectLiveRecords(
  db: Db,
  userId: string,
  exercise: { id: string; type: ExerciseType },
  workoutId: string,
  set: SetRow,
): Promise<PrRecord[]> {
  const candidates = recordCandidates(exercise.type, toPrSet(set));
  if (candidates.length === 0) return [];

  const [stored, sameWorkout] = await Promise.all([
    db.personalRecord.findMany({
      where: { userId, exerciseId: exercise.id },
      select: { type: true, value: true, weightKg: true },
    }),
    db.setLog.findMany({
      where: { id: { not: set.id }, workoutExercise: { workoutId, exerciseId: exercise.id } },
    }),
  ]);

  const bests = bestsFromRecords(
    stored.map((r) => ({
      type: r.type,
      value: r.value.toNumber(),
      weightKg: r.weightKg?.toNumber() ?? null,
    })),
  );
  for (const other of sameWorkout) {
    for (const candidate of recordCandidates(exercise.type, toPrSet(other)))
      addToBests(bests, candidate);
  }
  return detectPersonalRecords(exercise.type, toPrSet(set), bests);
}
