import type {
  ActiveWorkoutDto,
  ActiveWorkoutExerciseDto,
  FinishWorkoutDto,
  RoutineDto,
  SetSavedDto,
  WorkoutDetailDto,
  WorkoutListItemDto,
} from "@aurafit/shared";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { type Browser, resetDatabase, signUpVerifiedUser } from "./helpers/auth.js";
import { type Library, seedLibrary, target } from "./helpers/fixtures.js";

const app = createApp();
const W = "/api/v1/workouts";
let lib: Library;

beforeEach(async () => {
  await resetDatabase();
  lib = await seedLibrary();
});

async function createRoutine(client: Browser, exercises: unknown[], name = "Push Day") {
  const res = await client.post("/api/v1/routines").send({ name, exercises });
  expect(res.status).toBe(201);
  return res.body.data as RoutineDto;
}

async function start(client: Browser, body: Record<string, unknown> = {}) {
  const res = await client.post(`${W}/start`).send(body);
  expect([200, 201]).toContain(res.status);
  return res.body.data as ActiveWorkoutDto;
}

async function addExercise(client: Browser, workoutId: string, exerciseId: string) {
  const res = await client.post(`${W}/${workoutId}/exercises`).send({ exerciseId });
  expect(res.status).toBe(201);
  return res.body.data as ActiveWorkoutExerciseDto;
}

async function logSet(
  client: Browser,
  workoutId: string,
  weId: string,
  body: Record<string, unknown>,
) {
  const res = await client.post(`${W}/${workoutId}/exercises/${weId}/sets`).send(body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data as SetSavedDto;
}

async function finish(client: Browser, workoutId: string) {
  const res = await client.post(`${W}/${workoutId}/finish`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.data as FinishWorkoutDto;
}

/** A whole bench session: an empty workout, the sets as [kg, reps], finished. */
async function benchSession(client: Browser, sets: Array<[number, number]>) {
  const workout = await start(client);
  const we = await addExercise(client, workout.id, lib.exercises.bench.id);
  for (const [weightKg, reps] of sets) await logSet(client, workout.id, we.id, { weightKg, reps });
  return finish(client, workout.id);
}

const records = (userId: string) =>
  prisma.personalRecord.findMany({
    where: { userId },
    orderBy: [{ achievedAt: "asc" }, { type: "asc" }],
  });

describe("workout endpoints require login", () => {
  it("returns 401 without a session", async () => {
    await request(app).post(`${W}/start`).send({}).expect(401);
    await request(app).get(`${W}/active`).expect(401);
    await request(app).get(W).expect(401);
  });
});

describe("starting a workout", () => {
  it("starting twice returns the same workout", async () => {
    const { client, user } = await signUpVerifiedUser(app);

    const first = await client.post(`${W}/start`).send({});
    expect(first.status).toBe(201);
    const second = await client.post(`${W}/start`).send({ name: "Another" });
    expect(second.status).toBe(200);
    expect(second.body.message).toBe("A workout is already in progress");
    expect(second.body.data.id).toBe(first.body.data.id);

    expect(await prisma.workout.count({ where: { userId: user.id } })).toBe(1);
  });

  it("two starts at the same moment still make one workout", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    const results = await Promise.all([
      client.post(`${W}/start`).send({}),
      client.post(`${W}/start`).send({}),
      client.post(`${W}/start`).send({}),
    ]);
    const ids = new Set(results.map((r) => r.body.data.id));
    expect(ids.size).toBe(1);
    expect(await prisma.workout.count({ where: { userId: user.id } })).toBe(1);
  });

  it("from a routine: copies every target and a first-time suggestion", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, [
      target(lib.exercises.bench.id, { repMin: 6, repMax: 10, incrementKg: 2.5, restSeconds: 150 }),
      target(lib.exercises.pushUp.id, { targetSets: 2 }),
    ]);

    const workout = await start(client, { routineId: routine.id });
    expect(workout).toMatchObject({
      name: "Push Day",
      status: "IN_PROGRESS",
      routineId: routine.id,
    });
    expect(workout.exercises.map((e) => e.exercise.name)).toEqual([
      "Barbell Bench Press",
      "Push-Up",
    ]);
    expect(workout.exercises[0]!.target).toMatchObject({
      sets: 3,
      repMin: 6,
      repMax: 10,
      incrementKg: 2.5,
      restSeconds: 150,
      source: "routine",
      suggestion: { kind: "FIRST_TIME", suggestedWeightKg: null, suggestedReps: [6, 6, 6] },
    });
    expect(workout.exercises[0]!.lastTime).toBeNull();
    expect(workout.exercises[1]!.target?.suggestion.suggestedReps).toEqual([8, 8]);
  });

  it("cannot start from another user's routine or an archived one", async () => {
    const a = await signUpVerifiedUser(app);
    const b = await signUpVerifiedUser(app);
    const routine = await createRoutine(a.client, [target(lib.exercises.bench.id)]);

    await b.client.post(`${W}/start`).send({ routineId: routine.id }).expect(404);
    await a.client.delete(`/api/v1/routines/${routine.id}`).expect(200);
    await a.client.post(`${W}/start`).send({ routineId: routine.id }).expect(404);
    expect(await prisma.workout.count()).toBe(0);
  });

  it("GET /active returns null when nothing is in progress", async () => {
    const { client } = await signUpVerifiedUser(app);
    const res = await client.get(`${W}/active`).expect(200);
    expect(res.body).toEqual({ success: true, data: null });
  });
});

describe("exercises in a workout", () => {
  it("an exercise added on the fly takes targets from the user's routine, else defaults", async () => {
    const { client } = await signUpVerifiedUser(app);
    await createRoutine(client, [
      target(lib.exercises.bench.id, { repMin: 5, repMax: 5, targetSets: 5 }),
    ]);
    const workout = await start(client);

    const bench = await addExercise(client, workout.id, lib.exercises.bench.id);
    expect(bench.target).toMatchObject({ sets: 5, repMin: 5, repMax: 5, source: "routine" });

    const squat = await addExercise(client, workout.id, lib.exercises.squat.id);
    expect(squat.target).toMatchObject({
      sets: 3,
      repMin: 8,
      repMax: 12,
      incrementKg: 2.5, // the user's default increment
      restSeconds: 120, // the user's default rest
      source: "default",
    });

    const plank = await addExercise(client, workout.id, lib.exercises.plank.id);
    expect(plank.target?.suggestion.suggestedDurationSeconds).toEqual([30, 30, 30]);
    expect([bench.position, squat.position, plank.position]).toEqual([0, 1, 2]);
  });

  it("cannot add another user's custom exercise or an archived one", async () => {
    const a = await signUpVerifiedUser(app);
    const b = await signUpVerifiedUser(app);
    const custom = await b.client
      .post("/api/v1/exercises")
      .send({ name: "B's Curl", type: "WEIGHT_REPS", equipment: "DUMBBELL" })
      .expect(201);
    const workout = await start(a.client);

    await a.client
      .post(`${W}/${workout.id}/exercises`)
      .send({ exerciseId: custom.body.data.id })
      .expect(404);

    await prisma.exercise.update({
      where: { id: lib.exercises.squat.id },
      data: { archivedAt: new Date() },
    });
    const res = await a.client
      .post(`${W}/${workout.id}/exercises`)
      .send({ exerciseId: lib.exercises.squat.id })
      .expect(422);
    expect(res.body.errors).toEqual([
      { field: "body.exerciseId", message: "This exercise is archived" },
    ]);
  });

  it("reorders with the full list and rejects a partial one", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const a = await addExercise(client, workout.id, lib.exercises.bench.id);
    const b = await addExercise(client, workout.id, lib.exercises.squat.id);
    const c = await addExercise(client, workout.id, lib.exercises.pushUp.id);

    await client
      .put(`${W}/${workout.id}/exercises/order`)
      .send({ workoutExerciseIds: [c.id, a.id] })
      .expect(422);
    await client
      .put(`${W}/${workout.id}/exercises/order`)
      .send({ workoutExerciseIds: [c.id, a.id, a.id] })
      .expect(422);

    const res = await client
      .put(`${W}/${workout.id}/exercises/order`)
      .send({ workoutExerciseIds: [c.id, a.id, b.id] })
      .expect(200);
    expect(res.body.data.exercises.map((e: { id: string }) => e.id)).toEqual([c.id, a.id, b.id]);
  });

  it("removes an exercise with its sets and closes the gap", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const a = await addExercise(client, workout.id, lib.exercises.bench.id);
    const b = await addExercise(client, workout.id, lib.exercises.squat.id);
    await logSet(client, workout.id, a.id, { weightKg: 60, reps: 10 });

    await client.delete(`${W}/${workout.id}/exercises/${a.id}`).expect(200);
    const res = await client.get(`${W}/active`).expect(200);
    expect(res.body.data.exercises).toEqual([expect.objectContaining({ id: b.id, position: 0 })]);
    expect(await prisma.setLog.count()).toBe(0);
  });

  it("updates exercise notes", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const we = await addExercise(client, workout.id, lib.exercises.bench.id);
    const res = await client
      .patch(`${W}/${workout.id}/exercises/${we.id}`)
      .send({ notes: "Pause reps" })
      .expect(200);
    expect(res.body.data.notes).toBe("Pause reps");
  });
});

describe("logging sets", () => {
  it("saves each set at once, in order, completed by default", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const we = await addExercise(client, workout.id, lib.exercises.bench.id);

    const warmup = await logSet(client, workout.id, we.id, {
      setType: "WARMUP",
      weightKg: 20,
      reps: 10,
    });
    const set = await logSet(client, workout.id, we.id, { weightKg: 60, reps: 10, rpe: 8.5 });
    expect(warmup.set.position).toBe(0);
    expect(set.set).toMatchObject({
      position: 1,
      setType: "WORKING",
      weightKg: 60,
      reps: 10,
      rpe: 8.5,
      personalRecords: [],
    });
    expect(set.set.completedAt).not.toBeNull();
    expect(set.newPersonalRecords).toEqual([]); // the very first sets are baselines

    expect(
      await prisma.setLog.count({ where: { workoutExercise: { workoutId: workout.id } } }),
    ).toBe(2);
  });

  it("checks the fields each exercise type needs", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const bench = await addExercise(client, workout.id, lib.exercises.bench.id);
    const pushUp = await addExercise(client, workout.id, lib.exercises.pushUp.id);
    const plank = await addExercise(client, workout.id, lib.exercises.plank.id);
    const sets = (weId: string) => `${W}/${workout.id}/exercises/${weId}/sets`;

    let res = await client.post(sets(bench.id)).send({ reps: 10 }).expect(422);
    expect(res.body.errors).toEqual([{ field: "body.weightKg", message: "Weight is required" }]);

    res = await client
      .post(sets(bench.id))
      .send({ weightKg: 60, reps: 10, durationSeconds: 30 })
      .expect(422);
    expect(res.body.errors[0]).toEqual({
      field: "body.durationSeconds",
      message: "Not used for weight and reps exercises",
    });

    // Bodyweight: reps only; added weight is optional.
    await logSet(client, workout.id, pushUp.id, { reps: 15 });
    await logSet(client, workout.id, pushUp.id, { reps: 8, weightKg: 10 });

    await client.post(sets(plank.id)).send({ reps: 10 }).expect(422);
    await logSet(client, workout.id, plank.id, { durationSeconds: 45 });

    // A planned set can be saved before it is done.
    const planned = await logSet(client, workout.id, bench.id, { completed: false });
    expect(planned.set.completedAt).toBeNull();

    // Ranges come from the shared schema.
    await client.post(sets(bench.id)).send({ weightKg: 1001, reps: 5 }).expect(422);
    await client.post(sets(bench.id)).send({ weightKg: 60, reps: 5, rpe: 8.3 }).expect(422);
  });

  it("updates a set (completing a planned one) and deletes a set, closing the gap", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const we = await addExercise(client, workout.id, lib.exercises.bench.id);
    const s1 = await logSet(client, workout.id, we.id, { weightKg: 60, reps: 10 });
    const s2 = await logSet(client, workout.id, we.id, { completed: false });
    const s3 = await logSet(client, workout.id, we.id, { weightKg: 60, reps: 8 });

    const res = await client
      .patch(`${W}/${workout.id}/exercises/${we.id}/sets/${s2.set.id}`)
      .send({ weightKg: 60, reps: 9, completed: true })
      .expect(200);
    expect(res.body.data.set).toMatchObject({ reps: 9, weightKg: 60 });
    expect(res.body.data.set.completedAt).not.toBeNull();

    await client.delete(`${W}/${workout.id}/exercises/${we.id}/sets/${s1.set.id}`).expect(200);
    const active = (await client.get(`${W}/active`)).body.data as ActiveWorkoutDto;
    expect(active.exercises[0]!.sets.map((s) => [s.id, s.position])).toEqual([
      [s2.set.id, 0],
      [s3.set.id, 1],
    ]);
  });

  it("user B cannot add a set to user A's workout", async () => {
    const a = await signUpVerifiedUser(app);
    const b = await signUpVerifiedUser(app);
    const workout = await start(a.client);
    const we = await addExercise(a.client, workout.id, lib.exercises.bench.id);
    const own = await logSet(a.client, workout.id, we.id, { weightKg: 60, reps: 10 });

    const path = `${W}/${workout.id}/exercises/${we.id}/sets`;
    const res = await b.client.post(path).send({ weightKg: 200, reps: 10 }).expect(404);
    expect(res.body.message).toBe("Exercise not found in this workout");
    await b.client.patch(`${path}/${own.set.id}`).send({ reps: 1 }).expect(404);
    await b.client.delete(`${path}/${own.set.id}`).expect(404);

    // B can't reach the workout any other way either.
    await b.client.get(`${W}/${workout.id}`).expect(404);
    await b.client
      .post(`${W}/${workout.id}/exercises`)
      .send({ exerciseId: lib.exercises.squat.id })
      .expect(404);
    await b.client.post(`${W}/${workout.id}/finish`).expect(404);
    await b.client.post(`${W}/${workout.id}/discard`).expect(404);
    await b.client.delete(`${W}/${workout.id}`).expect(404);
    expect((await b.client.get(`${W}/active`)).body.data).toBeNull();

    const sets = await prisma.setLog.findMany({
      where: { workoutExercise: { workoutId: workout.id } },
    });
    expect(sets.map((s) => [s.weightKg?.toNumber(), s.reps])).toEqual([[60, 10]]);
    expect((await prisma.workout.findUnique({ where: { id: workout.id } }))?.status).toBe(
      "IN_PROGRESS",
    );
  });
});

describe("ownership: nested ids", () => {
  it("user B gets 404 on every remaining workout endpoint, and nothing changes", async () => {
    const a = await signUpVerifiedUser(app);
    const b = await signUpVerifiedUser(app);
    const workout = await start(a.client, { name: "A's session" });
    const bench = await addExercise(a.client, workout.id, lib.exercises.bench.id);
    const squat = await addExercise(a.client, workout.id, lib.exercises.squat.id);

    await b.client.patch(`${W}/${workout.id}`).send({ name: "Hijacked" }).expect(404);
    await b.client
      .put(`${W}/${workout.id}/exercises/order`)
      .send({ workoutExerciseIds: [squat.id, bench.id] })
      .expect(404);
    await b.client
      .patch(`${W}/${workout.id}/exercises/${bench.id}`)
      .send({ notes: "hijacked" })
      .expect(404);
    await b.client.delete(`${W}/${workout.id}/exercises/${bench.id}`).expect(404);

    const after = await prisma.workout.findUniqueOrThrow({
      where: { id: workout.id },
      include: { exercises: { orderBy: { position: "asc" } } },
    });
    expect(after.name).toBe("A's session");
    expect(after.exercises.map((e) => [e.id, e.notes])).toEqual([
      [bench.id, null],
      [squat.id, null],
    ]);
  });

  it("B's own workout id does not unlock A's exercise or set ids", async () => {
    const a = await signUpVerifiedUser(app);
    const b = await signUpVerifiedUser(app);
    const aWorkout = await start(a.client);
    const aWe = await addExercise(a.client, aWorkout.id, lib.exercises.bench.id);
    const aSet = await logSet(a.client, aWorkout.id, aWe.id, { weightKg: 60, reps: 10 });

    const bWorkout = await start(b.client);
    const bWe = await addExercise(b.client, bWorkout.id, lib.exercises.bench.id);
    const mixed = `${W}/${bWorkout.id}/exercises/${aWe.id}`;

    await b.client.post(`${mixed}/sets`).send({ weightKg: 1, reps: 1 }).expect(404);
    await b.client.patch(`${mixed}/sets/${aSet.set.id}`).send({ reps: 1 }).expect(404);
    await b.client.delete(`${mixed}/sets/${aSet.set.id}`).expect(404);
    await b.client.patch(mixed).send({ notes: "x" }).expect(404);
    await b.client.delete(mixed).expect(404);
    // A's set id under B's own workout exercise is not found either.
    const ownPath = `${W}/${bWorkout.id}/exercises/${bWe.id}/sets/${aSet.set.id}`;
    await b.client.patch(ownPath).send({ reps: 1 }).expect(404);
    await b.client.delete(ownPath).expect(404);
    // Reordering B's workout with A's ids is rejected.
    await b.client
      .put(`${W}/${bWorkout.id}/exercises/order`)
      .send({ workoutExerciseIds: [aWe.id] })
      .expect(422);

    const set = await prisma.setLog.findUniqueOrThrow({ where: { id: aSet.set.id } });
    expect([set.weightKg?.toNumber(), set.reps, set.workoutExerciseId]).toEqual([60, 10, aWe.id]);
  });
});

describe("last time with several exercises", () => {
  it("each exercise gets its own last session (history is loaded in one batch)", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, [
      target(lib.exercises.bench.id),
      target(lib.exercises.squat.id),
    ]);

    const first = await start(client, { routineId: routine.id });
    const [bench1, squat1] = first.exercises;
    await logSet(client, first.id, bench1!.id, { weightKg: 60, reps: 10 });
    await logSet(client, first.id, squat1!.id, { weightKg: 100, reps: 5 });
    await finish(client, first.id);

    // A later session with only bench: squat's last time is still the first session.
    const second = await start(client);
    const bench2 = await addExercise(client, second.id, lib.exercises.bench.id);
    await logSet(client, second.id, bench2.id, { weightKg: 62.5, reps: 8 });
    await finish(client, second.id);

    const next = await start(client, { routineId: routine.id });
    const lastOf = (i: number) =>
      next.exercises[i]!.lastTime?.sets.map((s) => [s.weightKg, s.reps]);
    expect(next.exercises.map((e) => e.lastTime?.workoutId)).toEqual([second.id, first.id]);
    expect(lastOf(0)).toEqual([[62.5, 8]]);
    expect(lastOf(1)).toEqual([[100, 5]]);

    // The workout in progress itself is never its own "last time".
    await logSet(client, next.id, next.exercises[0]!.id, { weightKg: 65, reps: 8 });
    const active = (await client.get(`${W}/active`)).body.data as ActiveWorkoutDto;
    expect(active.exercises.map((e) => e.lastTime?.workoutId)).toEqual([second.id, first.id]);

    // A brand-new exercise has no history.
    const fresh = await addExercise(client, next.id, lib.exercises.plank.id);
    expect(fresh.lastTime).toBeNull();
  });
});

describe("finishing a workout", () => {
  it("returns a summary; drops planned sets and empty exercises", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const bench = await addExercise(client, workout.id, lib.exercises.bench.id);
    await addExercise(client, workout.id, lib.exercises.squat.id); // nothing logged
    const pushUp = await addExercise(client, workout.id, lib.exercises.pushUp.id);

    await logSet(client, workout.id, bench.id, { setType: "WARMUP", weightKg: 20, reps: 10 });
    await logSet(client, workout.id, bench.id, { weightKg: 60, reps: 10 });
    await logSet(client, workout.id, bench.id, { weightKg: 60, reps: 9 });
    await logSet(client, workout.id, bench.id, { setType: "DROP", weightKg: 40, reps: 12 });
    await logSet(client, workout.id, bench.id, { completed: false });
    await logSet(client, workout.id, pushUp.id, { reps: 20 });

    const result = await finish(client, workout.id);
    expect(result.workout.status).toBe("COMPLETED");
    expect(result.workout.finishedAt).not.toBeNull();
    expect(result.workout.exercises.map((e) => [e.exercise.name, e.position])).toEqual([
      ["Barbell Bench Press", 0],
      ["Push-Up", 1],
    ]);
    expect(result.summary).toEqual({
      durationSeconds: expect.any(Number),
      exerciseCount: 2,
      setCount: 4, // 2 working + 1 drop bench, 1 push-up; the warm-up is separate
      warmupSetCount: 1,
      totalVolumeKg: 60 * 10 + 60 * 9 + 40 * 12, // warm-up excluded, push-ups add no load
      personalRecordCount: 0,
    });
    expect(result.newPersonalRecords).toEqual([]);

    const active = await client.get(`${W}/active`).expect(200);
    expect(active.body.data).toBeNull();
  });

  it("finish creates correct PRs (first time is a baseline, then real records)", async () => {
    const { client, user } = await signUpVerifiedUser(app);

    const first = await benchSession(client, [
      [60, 12],
      [60, 10],
    ]);
    expect(first.newPersonalRecords).toEqual([]);
    const baselines = await records(user.id);
    expect(baselines.map((r) => [r.type, r.value.toNumber(), r.previousValue])).toEqual([
      ["MAX_WEIGHT", 60, null],
      ["E1RM", 84, null],
      ["MAX_REPS_AT_WEIGHT", 12, null],
      ["SET_VOLUME", 720, null],
    ]);

    const second = await benchSession(client, [
      [62.5, 12], // heavier; 12 reps at 62.5 is more than at 60, so not dominated
      [62.5, 8],
    ]);
    const prs = second.newPersonalRecords.map((r) => [
      r.type,
      r.value,
      r.previousValue,
      r.weightKg,
    ]);
    expect(prs).toEqual([
      ["MAX_WEIGHT", 62.5, 60, null],
      ["E1RM", 87.5, 84, null],
      ["SET_VOLUME", 750, 720, null],
    ]);
    // 12 reps at 62.5 kg is the first set at that weight: a baseline, not a record.
    expect(second.summary.personalRecordCount).toBe(3);
    expect(second.newPersonalRecords[0]).toMatchObject({ exerciseName: "Barbell Bench Press" });

    // The set that broke them carries the record types.
    const detail = (await client.get(`${W}/${second.workout.id}`)).body.data as WorkoutDetailDto;
    expect(detail.exercises[0]!.sets[0]!.personalRecords.sort()).toEqual([
      "E1RM",
      "MAX_WEIGHT",
      "SET_VOLUME",
    ]);
    expect(detail.summary.personalRecordCount).toBe(3);
  });

  it("reports a record the moment a set beats it", async () => {
    const { client } = await signUpVerifiedUser(app);
    await benchSession(client, [[100, 5]]);

    const workout = await start(client);
    const we =
      workout.exercises[0] ?? (await addExercise(client, workout.id, lib.exercises.bench.id));
    const tie = await logSet(client, workout.id, we.id, { weightKg: 100, reps: 5 });
    expect(tie.newPersonalRecords).toEqual([]);

    const better = await logSet(client, workout.id, we.id, { weightKg: 100, reps: 6 });
    expect(better.newPersonalRecords.map((r) => [r.type, r.value, r.previousValue])).toEqual([
      ["E1RM", 120, 116.67],
      ["MAX_REPS_AT_WEIGHT", 6, 5],
      ["SET_VOLUME", 600, 500],
    ]);

    // Compared with this workout's own sets too: a repeat of 100 × 6 is no longer a record.
    const again = await logSet(client, workout.id, we.id, { weightKg: 100, reps: 6 });
    expect(again.newPersonalRecords).toEqual([]);

    // Warm-ups never count.
    const warmup = await logSet(client, workout.id, we.id, {
      setType: "WARMUP",
      weightKg: 150,
      reps: 5,
    });
    expect(warmup.newPersonalRecords).toEqual([]);
  });

  it("the next workout shows last time and the engine's suggestion", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, [target(lib.exercises.bench.id)]);

    const first = await start(client, { routineId: routine.id });
    const we = first.exercises[0]!;
    await logSet(client, first.id, we.id, { setType: "WARMUP", weightKg: 20, reps: 10 });
    for (let i = 0; i < 3; i++) await logSet(client, first.id, we.id, { weightKg: 60, reps: 12 });
    await finish(client, first.id);

    const next = await start(client, { routineId: routine.id });
    const bench = next.exercises[0]!;
    expect(bench.target?.suggestion).toMatchObject({
      kind: "INCREASE_WEIGHT",
      label: "Increase weight.",
      suggestedWeightKg: 62.5,
      suggestedReps: [8, 8, 8],
      reason: "All 3 sets reached 12 reps at 60 kg.",
    });
    expect(bench.lastTime?.workoutId).toBe(first.id);
    expect(bench.lastTime?.sets.map((s) => [s.setType, s.weightKg, s.reps])).toEqual([
      ["WARMUP", 20, 10],
      ["WORKING", 60, 12],
      ["WORKING", 60, 12],
      ["WORKING", 60, 12],
    ]);

    // GET /active gives the same view.
    const active = (await client.get(`${W}/active`)).body.data as ActiveWorkoutDto;
    expect(active.exercises[0]!.lastTime?.workoutId).toBe(first.id);
    expect(active.exercises[0]!.target?.suggestion.kind).toBe("INCREASE_WEIGHT");
  });

  it("suggests a 10% deload after two sessions below the range", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, [target(lib.exercises.bench.id)]);
    for (const reps of [
      [8, 7, 6],
      [8, 7, 7],
    ]) {
      const w = await start(client, { routineId: routine.id });
      for (const r of reps)
        await logSet(client, w.id, w.exercises[0]!.id, { weightKg: 100, reps: r });
      await finish(client, w.id);
    }
    const next = await start(client, { routineId: routine.id });
    expect(next.exercises[0]!.target?.suggestion).toMatchObject({
      kind: "DELOAD",
      label: "Deload 10%.",
      suggestedWeightKg: 90,
    });
  });

  it("refuses to finish with nothing logged, and changes nothing", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    const we = await addExercise(client, workout.id, lib.exercises.bench.id);
    await logSet(client, workout.id, we.id, { completed: false });

    const res = await client.post(`${W}/${workout.id}/finish`).expect(422);
    expect(res.body.message).toMatch(/Log at least one set/);
    const after = (await client.get(`${W}/active`)).body.data as ActiveWorkoutDto;
    expect(after.id).toBe(workout.id);
    expect(after.exercises[0]!.sets).toHaveLength(1); // rolled back
  });

  it("finishing twice is a conflict", async () => {
    const { client } = await signUpVerifiedUser(app);
    const done = await benchSession(client, [[60, 10]]);
    await client.post(`${W}/${done.workout.id}/finish`).expect(409);
  });
});

describe("history stays correct", () => {
  it("editing a routine does not change past workouts", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, [
      target(lib.exercises.bench.id, { repMin: 8, repMax: 12, incrementKg: 2.5 }),
    ]);
    const workout = await start(client, { routineId: routine.id });
    await logSet(client, workout.id, workout.exercises[0]!.id, { weightKg: 60, reps: 10 });
    await finish(client, workout.id);

    await client
      .put(`/api/v1/routines/${routine.id}/exercises`)
      .send({
        exercises: [
          target(lib.exercises.squat.id),
          target(lib.exercises.bench.id, { repMin: 3, repMax: 5, incrementKg: 5, targetSets: 5 }),
        ],
      })
      .expect(200);
    await client.patch(`/api/v1/routines/${routine.id}`).send({ name: "Renamed" }).expect(200);

    const past = (await client.get(`${W}/${workout.id}`)).body.data as WorkoutDetailDto;
    expect(past.name).toBe("Push Day");
    expect(past.exercises.map((e) => e.exercise.name)).toEqual(["Barbell Bench Press"]);
    expect(past.exercises[0]!.target).toMatchObject({
      sets: 3,
      repMin: 8,
      repMax: 12,
      incrementKg: 2.5,
    });

    // A new workout uses the new targets.
    const next = await start(client, { routineId: routine.id });
    expect(next.exercises[1]!.target).toMatchObject({
      sets: 5,
      repMin: 3,
      repMax: 5,
      incrementKg: 5,
    });
  });

  it("deleting a workout recomputes PRs", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    await benchSession(client, [[60, 10]]);
    const heavy = await benchSession(client, [[70, 10]]);
    const middle = await benchSession(client, [[65, 10]]);
    const maxWeight = async () =>
      (await records(user.id))
        .filter((r) => r.type === "MAX_WEIGHT")
        .map((r) => [r.value.toNumber(), r.previousValue?.toNumber() ?? null]);

    expect(await maxWeight()).toEqual([
      [60, null],
      [70, 60],
    ]);
    expect(middle.newPersonalRecords.find((r) => r.type === "MAX_WEIGHT")).toBeUndefined();

    await client.delete(`${W}/${heavy.workout.id}`).expect(200);
    expect(await maxWeight()).toEqual([
      [60, null],
      [65, 60], // with the 70 kg session gone, 65 kg is now the record
    ]);
    await client.get(`${W}/${heavy.workout.id}`).expect(404);
  });

  it("editing or deleting a set of a finished workout recomputes PRs", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    await benchSession(client, [[60, 10]]);
    const second = await benchSession(client, [[70, 10]]);
    const we = second.workout.exercises[0]!;
    const set = we.sets[0]!;
    const path = `${W}/${second.workout.id}/exercises/${we.id}/sets/${set.id}`;

    // A typo fix: it was 50 kg, not 70.
    const res = await client.patch(path).send({ weightKg: 50 }).expect(200);
    expect(res.body.data.newPersonalRecords).toEqual([]);
    let maxWeights = (await records(user.id)).filter((r) => r.type === "MAX_WEIGHT");
    expect(maxWeights.map((r) => r.value.toNumber())).toEqual([60]);

    await client.patch(path).send({ weightKg: 80 }).expect(200);
    maxWeights = (await records(user.id)).filter((r) => r.type === "MAX_WEIGHT");
    expect(maxWeights.map((r) => r.value.toNumber())).toEqual([60, 80]);

    await client.patch(path).send({ completed: false }).expect(422);
    await client.delete(path).expect(200);
    maxWeights = (await records(user.id)).filter((r) => r.type === "MAX_WEIGHT");
    expect(maxWeights.map((r) => r.value.toNumber())).toEqual([60]);
  });

  it("moving a workout's start time reorders history and recomputes PRs", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    const light = await benchSession(client, [[60, 10]]);
    const heavy = await benchSession(client, [[70, 10]]);
    await prisma.workout.update({
      where: { id: heavy.workout.id },
      data: { startedAt: new Date(Date.now() - 3_600_000) },
    });

    // The 60 kg session actually came after the 70 kg one.
    await client
      .patch(`${W}/${light.workout.id}`)
      .send({ startedAt: new Date(Date.now() - 60_000).toISOString() })
      .expect(200);

    const maxWeight = (await records(user.id)).filter((r) => r.type === "MAX_WEIGHT");
    expect(maxWeight.map((r) => [r.value.toNumber(), r.previousValue])).toEqual([[70, null]]);
  });
});

describe("discard, edit, list", () => {
  it("discards the workout in progress; it disappears", async () => {
    const { client } = await signUpVerifiedUser(app);
    const workout = await start(client);
    await client.post(`${W}/${workout.id}/discard`).expect(200);

    expect((await client.get(`${W}/active`)).body.data).toBeNull();
    await client.get(`${W}/${workout.id}`).expect(404);
    const next = await client.post(`${W}/start`).send({}).expect(201);
    expect(next.body.data.id).not.toBe(workout.id);

    const done = await benchSession(client, [[60, 10]]);
    await client.post(`${W}/${done.workout.id}/discard`).expect(409);
  });

  it("edits name, notes and times, and rejects a finish before the start", async () => {
    const { client } = await signUpVerifiedUser(app);
    const done = await benchSession(client, [[60, 10]]);
    const startedAt = new Date(Date.now() - 2 * 3_600_000).toISOString();
    const finishedAt = new Date(Date.now() - 3_600_000).toISOString();

    const res = await client
      .patch(`${W}/${done.workout.id}`)
      .send({ name: "Morning push", notes: "Felt strong", startedAt, finishedAt })
      .expect(200);
    expect(res.body.data).toMatchObject({
      name: "Morning push",
      notes: "Felt strong",
      startedAt,
      finishedAt,
    });
    expect(res.body.data.summary.durationSeconds).toBe(3600);

    const bad = await client
      .patch(`${W}/${done.workout.id}`)
      .send({ finishedAt: new Date(Date.now() - 3 * 3_600_000).toISOString() })
      .expect(422);
    expect(bad.body.errors[0].field).toBe("body.finishedAt");

    const active = await start(client);
    await client.patch(`${W}/${active.id}`).send({ finishedAt }).expect(422);
    await client.patch(`${W}/${done.workout.id}`).send({ userId: "x" }).expect(422);
  });

  it("lists finished workouts newest first, paginated, with date filters", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    const ids: string[] = [];
    for (const day of ["2026-11-01", "2026-11-15", "2026-11-30"]) {
      const done = await benchSession(client, [[60, 10]]);
      await prisma.workout.update({
        where: { id: done.workout.id },
        data: { startedAt: new Date(`${day}T18:00:00Z`), finishedAt: new Date(`${day}T19:00:00Z`) },
      });
      ids.push(done.workout.id);
    }
    await start(client); // in progress: not listed
    const other = await signUpVerifiedUser(app);
    await benchSession(other.client, [[100, 5]]);

    let res = await client.get(`${W}?limit=2`).expect(200);
    expect(res.body.data.map((w: WorkoutListItemDto) => w.id)).toEqual([ids[2], ids[1]]);
    expect(res.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(res.body.data[0].summary).toMatchObject({
      durationSeconds: 3600,
      setCount: 1,
      totalVolumeKg: 600,
    });

    res = await client.get(`${W}?from=2026-11-10&to=2026-11-30`).expect(200);
    expect(res.body.data.map((w: WorkoutListItemDto) => w.id)).toEqual([ids[2], ids[1]]); // "to" is the whole day

    res = await client.get(`${W}?to=2026-11-15T12:00:00Z`).expect(200);
    expect(res.body.data.map((w: WorkoutListItemDto) => w.id)).toEqual([ids[0]]);

    await client.get(`${W}?from=2026-12-01&to=2026-11-01`).expect(422);
    await client.get(`${W}?from=yesterday`).expect(422);
    expect(await prisma.workout.count({ where: { userId: user.id } })).toBe(4);
  });
});
