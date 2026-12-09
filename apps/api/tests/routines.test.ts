import type { RoutineDto } from "@aurafit/shared";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { type Browser, resetDatabase, signUpVerifiedUser } from "./helpers/auth.js";
import { type Library, seedLibrary, target } from "./helpers/fixtures.js";

const app = createApp();
let lib: Library;

beforeEach(async () => {
  await resetDatabase();
  lib = await seedLibrary();
});

async function createRoutine(client: Browser, body: Record<string, unknown>) {
  const res = await client.post("/api/v1/routines").send(body);
  expect(res.status).toBe(201);
  return res.body.data as RoutineDto;
}

const exerciseNames = (r: RoutineDto) => r.exercises.map((e) => e.exercise.name);

describe("routine endpoints require login", () => {
  it("returns 401 without a session", async () => {
    await request(app).get("/api/v1/routines").expect(401);
    await request(app).get("/api/v1/routines/templates").expect(401);
  });
});

describe("creating and reading routines", () => {
  it("creates a routine with an ordered exercise list and targets", async () => {
    const { client, user } = await signUpVerifiedUser(app);

    const routine = await createRoutine(client, {
      name: "Push Day",
      notes: "Heavy first",
      exercises: [
        target(lib.exercises.bench.id, {
          repMin: 6,
          repMax: 10,
          incrementKg: 2.5,
          restSeconds: 150,
        }),
        target(lib.exercises.pushdown.id, { targetSets: 2, incrementKg: 1.25, notes: "Rope" }),
      ],
      userId: "someone-else", // must be ignored
    });

    expect(routine).toMatchObject({
      name: "Push Day",
      notes: "Heavy first",
      isTemplate: false,
      position: 0,
    });
    expect(routine.exercises).toEqual([
      expect.objectContaining({
        position: 0,
        exercise: expect.objectContaining({ name: "Barbell Bench Press" }),
        targetSets: 3,
        repMin: 6,
        repMax: 10,
        incrementKg: 2.5,
        restSeconds: 150,
        notes: null,
      }),
      expect.objectContaining({ position: 1, targetSets: 2, incrementKg: 1.25, notes: "Rope" }),
    ]);
    const row = await prisma.routine.findUniqueOrThrow({ where: { id: routine.id } });
    expect(row.userId).toBe(user.id);

    // The next routine goes to the end of the list.
    const second = await createRoutine(client, { name: "Leg Day" });
    expect(second.position).toBe(1);
    expect(second.exercises).toEqual([]);
  });

  it("rejects repMin > repMax with a field error", async () => {
    const { client } = await signUpVerifiedUser(app);

    const res = await client.post("/api/v1/routines").send({
      name: "Bad",
      exercises: [
        target(lib.exercises.bench.id),
        target(lib.exercises.squat.id, { repMin: 12, repMax: 8 }),
      ],
    });

    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual([
      {
        field: "body.exercises.1.repMax",
        message: "repMax must be greater than or equal to repMin",
      },
    ]);
    expect(await prisma.routine.count()).toBe(1); // only the template
  });

  it("validates targets: sets, increment decimals, rest, list size", async () => {
    const { client } = await signUpVerifiedUser(app);
    const res = await client.post("/api/v1/routines").send({
      name: "",
      exercises: [
        target(lib.exercises.bench.id, { targetSets: 0, incrementKg: 2.555, restSeconds: -1 }),
      ],
    });

    expect(res.status).toBe(422);
    expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      "body.exercises.0.incrementKg",
      "body.exercises.0.restSeconds",
      "body.exercises.0.targetSets",
      "body.name",
    ]);
  });

  it("only allows exercises I can see: unknown or another user's custom -> 422", async () => {
    const alice = await signUpVerifiedUser(app);
    const bob = await signUpVerifiedUser(app);
    const bobsExercise = await bob.client
      .post("/api/v1/exercises")
      .send({ name: "Bob Secret Row", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);

    const res = await alice.client.post("/api/v1/routines").send({
      name: "Sneaky",
      exercises: [
        target(lib.exercises.bench.id),
        target(bobsExercise.body.data.id),
        target("does-not-exist"),
      ],
    });

    expect(res.status).toBe(422);
    expect(res.body.errors).toEqual([
      { field: "body.exercises.1.exerciseId", message: "Exercise not found" },
      { field: "body.exercises.2.exerciseId", message: "Exercise not found" },
    ]);
  });

  it("can use my own custom exercise but not add an archived one", async () => {
    const { client } = await signUpVerifiedUser(app);
    const custom = await client
      .post("/api/v1/exercises")
      .send({ name: "My Move", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);
    await createRoutine(client, { name: "Mine", exercises: [target(custom.body.data.id)] });

    await prisma.exercise.update({
      where: { id: lib.exercises.plank.id },
      data: { archivedAt: new Date() },
    });
    const res = await client
      .post("/api/v1/routines")
      .send({ name: "Archived", exercises: [target(lib.exercises.plank.id)] });
    expect(res.status).toBe(422);
    expect(res.body.errors[0].message).toBe("This exercise is archived");
  });
});

describe("ownership: user B can never touch user A's routine", () => {
  it("returns 404 for every routine endpoint and changes nothing", async () => {
    const alice = await signUpVerifiedUser(app);
    const bob = await signUpVerifiedUser(app);
    const routine = await createRoutine(alice.client, {
      name: "Alice Push",
      exercises: [target(lib.exercises.bench.id)],
    });
    const id = routine.id;

    await bob.client.get(`/api/v1/routines/${id}`).expect(404);
    await bob.client.patch(`/api/v1/routines/${id}`).send({ name: "Mine" }).expect(404);
    await bob.client.put(`/api/v1/routines/${id}/exercises`).send({ exercises: [] }).expect(404);
    await bob.client.post(`/api/v1/routines/${id}/duplicate`).expect(404);
    await bob.client.delete(`/api/v1/routines/${id}`).expect(404);
    await bob.client.post(`/api/v1/routines/${id}/restore`).expect(404);
    // Not a template either, so it cannot be copied that way.
    await bob.client.post(`/api/v1/routines/templates/${id}/copy`).expect(404);

    const bobList = await bob.client.get("/api/v1/routines?includeArchived=true").expect(200);
    expect(bobList.body.data).toEqual([]);
    expect(await prisma.routine.count({ where: { userId: bob.user.id } })).toBe(0);

    const after = (await alice.client.get(`/api/v1/routines/${id}`).expect(200)).body
      .data as RoutineDto;
    expect(after).toMatchObject({ name: "Alice Push", archivedAt: null });
    expect(exerciseNames(after)).toEqual(["Barbell Bench Press"]);
  });
});

describe("PUT /routines/:id/exercises (replace and reorder)", () => {
  it("reorders: positions follow the array order", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, {
      name: "Full Body",
      exercises: [
        target(lib.exercises.squat.id),
        target(lib.exercises.bench.id),
        target(lib.exercises.pushdown.id),
      ],
    });
    const [squat, bench, pushdown] = routine.exercises;

    const res = await client.put(`/api/v1/routines/${routine.id}/exercises`).send({
      exercises: [pushdown, squat, bench].map((e) =>
        target(e!.exercise.id, {
          targetSets: e!.targetSets,
          repMin: e!.repMin,
          repMax: e!.repMax,
        }),
      ),
    });

    expect(res.status).toBe(200);
    const updated = res.body.data as RoutineDto;
    expect(exerciseNames(updated)).toEqual([
      "Triceps Pushdown",
      "Barbell Back Squat",
      "Barbell Bench Press",
    ]);
    expect(updated.exercises.map((e) => e.position)).toEqual([0, 1, 2]);

    const reread = (await client.get(`/api/v1/routines/${routine.id}`)).body.data as RoutineDto;
    expect(exerciseNames(reread)).toEqual(exerciseNames(updated));
    expect(await prisma.routineExercise.count({ where: { routineId: routine.id } })).toBe(3);
  });

  it("replaces targets, adds and removes exercises, and can empty the list", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, {
      name: "Push",
      exercises: [target(lib.exercises.bench.id), target(lib.exercises.pushdown.id)],
    });

    const res = await client.put(`/api/v1/routines/${routine.id}/exercises`).send({
      exercises: [
        target(lib.exercises.bench.id, { targetSets: 5, repMin: 3, repMax: 5 }),
        target(lib.exercises.pushUp.id),
      ],
    });
    expect(exerciseNames(res.body.data)).toEqual(["Barbell Bench Press", "Push-Up"]);
    expect(res.body.data.exercises[0]).toMatchObject({ targetSets: 5, repMin: 3, repMax: 5 });

    const empty = await client
      .put(`/api/v1/routines/${routine.id}/exercises`)
      .send({ exercises: [] });
    expect(empty.body.data.exercises).toEqual([]);
  });

  it("an invalid list leaves the existing list untouched", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, {
      name: "Push",
      exercises: [target(lib.exercises.bench.id), target(lib.exercises.pushdown.id)],
    });

    await client
      .put(`/api/v1/routines/${routine.id}/exercises`)
      .send({ exercises: [target(lib.exercises.squat.id), target("does-not-exist")] })
      .expect(422);
    await client
      .put(`/api/v1/routines/${routine.id}/exercises`)
      .send({ exercises: [target(lib.exercises.squat.id, { repMin: 10, repMax: 5 })] })
      .expect(422);

    const after = (await client.get(`/api/v1/routines/${routine.id}`)).body.data as RoutineDto;
    expect(exerciseNames(after)).toEqual(["Barbell Bench Press", "Triceps Pushdown"]);
  });

  it("keeps an exercise that was archived after it was added", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, {
      name: "Core",
      exercises: [target(lib.exercises.plank.id), target(lib.exercises.pushUp.id)],
    });
    await prisma.exercise.update({
      where: { id: lib.exercises.plank.id },
      data: { archivedAt: new Date() },
    });

    const res = await client.put(`/api/v1/routines/${routine.id}/exercises`).send({
      exercises: [target(lib.exercises.pushUp.id), target(lib.exercises.plank.id)],
    });
    expect(res.status).toBe(200);
    expect(exerciseNames(res.body.data)).toEqual(["Push-Up", "Plank"]);
  });
});

describe("update, duplicate, archive and restore", () => {
  it("updates name, notes and position", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, { name: "Push", notes: "old" });

    const res = await client
      .patch(`/api/v1/routines/${routine.id}`)
      .send({ name: "Push A", notes: null, position: 5 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: "Push A", notes: null, position: 5 });

    await client.patch(`/api/v1/routines/${routine.id}`).send({}).expect(422);
  });

  it("duplicates a routine with all its exercises and targets", async () => {
    const { client } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, {
      name: "Push",
      exercises: [
        target(lib.exercises.bench.id, { repMin: 5, repMax: 8 }),
        target(lib.exercises.pushdown.id, { notes: "Rope" }),
      ],
    });

    const res = await client.post(`/api/v1/routines/${routine.id}/duplicate`);

    expect(res.status).toBe(201);
    const copy = res.body.data as RoutineDto;
    expect(copy.id).not.toBe(routine.id);
    expect(copy.name).toBe("Push (copy)");
    expect(copy.position).toBe(1);
    const strip = (r: RoutineDto) => r.exercises.map(({ id: _id, ...rest }) => rest);
    expect(strip(copy)).toEqual(strip(routine));
  });

  it("DELETE archives (hidden by default, kept for history) and restore brings it back", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    const routine = await createRoutine(client, { name: "Old Plan" });
    await createRoutine(client, { name: "Current Plan" });
    await prisma.workout.create({
      data: { userId: user.id, routineId: routine.id, name: "Old Plan", status: "COMPLETED" },
    });

    const del = await client.delete(`/api/v1/routines/${routine.id}`);
    expect(del.status).toBe(200);
    expect(del.body.data.archivedAt).not.toBeNull();

    const list = await client.get("/api/v1/routines").expect(200);
    expect(list.body.data.map((r: RoutineDto) => r.name)).toEqual(["Current Plan"]);
    const all = await client.get("/api/v1/routines?includeArchived=true").expect(200);
    expect(all.body.data.map((r: RoutineDto) => r.name)).toEqual(["Old Plan", "Current Plan"]);
    // The workout still points at it.
    expect(await prisma.workout.count({ where: { routineId: routine.id } })).toBe(1);

    const restored = await client.post(`/api/v1/routines/${routine.id}/restore`).expect(200);
    expect(restored.body.data.archivedAt).toBeNull();
  });

  it("paginates the routine list", async () => {
    const { client } = await signUpVerifiedUser(app);
    for (const name of ["A", "B", "C"]) await createRoutine(client, { name });

    const res = await client.get("/api/v1/routines?limit=2&page=2").expect(200);
    expect(res.body.data.map((r: RoutineDto) => r.name)).toEqual(["C"]);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });
});

describe("starter templates", () => {
  it("lists templates and copies one into my routines", async () => {
    const { client, user } = await signUpVerifiedUser(app);

    const list = await client.get("/api/v1/routines/templates").expect(200);
    expect(list.body.data.map((r: RoutineDto) => r.name)).toEqual(["Push"]);
    expect(list.body.data[0].isTemplate).toBe(true);
    expect(list.body.meta.total).toBe(1);

    const res = await client.post(`/api/v1/routines/templates/${lib.template.id}/copy`);
    expect(res.status).toBe(201);
    const copy = res.body.data as RoutineDto;
    expect(copy).toMatchObject({ name: "Push", isTemplate: false });
    expect(exerciseNames(copy)).toEqual(["Barbell Bench Press", "Triceps Pushdown"]);
    expect(copy.exercises[1]).toMatchObject({ repMin: 10, repMax: 15, incrementKg: 1.25 });

    const row = await prisma.routine.findUniqueOrThrow({ where: { id: copy.id } });
    expect(row.userId).toBe(user.id);
    // Editing the copy never changes the template.
    await client.put(`/api/v1/routines/${copy.id}/exercises`).send({ exercises: [] }).expect(200);
    expect(await prisma.routineExercise.count({ where: { routineId: lib.template.id } })).toBe(2);
  });

  it("templates are read-only through the routine endpoints (404)", async () => {
    const { client } = await signUpVerifiedUser(app);
    const id = lib.template.id;

    await client.get(`/api/v1/routines/${id}`).expect(404);
    await client.patch(`/api/v1/routines/${id}`).send({ name: "Mine" }).expect(404);
    await client.put(`/api/v1/routines/${id}/exercises`).send({ exercises: [] }).expect(404);
    await client.delete(`/api/v1/routines/${id}`).expect(404);
    expect(await prisma.routineExercise.count({ where: { routineId: id } })).toBe(2);
  });
});
