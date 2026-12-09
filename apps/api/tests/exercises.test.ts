import type { ExerciseDto } from "@aurafit/shared";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { resetDatabase, signUpVerifiedUser } from "./helpers/auth.js";
import { type Library, seedLibrary, signUpAdmin } from "./helpers/fixtures.js";

const app = createApp();
let lib: Library;

beforeEach(async () => {
  await resetDatabase();
  lib = await seedLibrary();
});

const names = (items: ExerciseDto[]) => items.map((e) => e.name);

describe("exercise endpoints require login", () => {
  it.each([
    ["get", "/api/v1/exercises"],
    ["get", "/api/v1/muscle-groups"],
    ["post", "/api/v1/exercises"],
  ] as const)("%s %s without a session -> 401", async (method, path) => {
    const res = await request(app)[method](path);
    expect(res.status).toBe(401);
  });
});

describe("GET /api/v1/exercises", () => {
  it("lists the shared library plus my custom exercises, never another user's", async () => {
    const alice = await signUpVerifiedUser(app);
    const bob = await signUpVerifiedUser(app);
    await alice.client
      .post("/api/v1/exercises")
      .send({ name: "Alice Landmine Press", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);
    await bob.client
      .post("/api/v1/exercises")
      .send({ name: "Bob Secret Row", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);

    const res = await alice.client.get("/api/v1/exercises");

    expect(res.status).toBe(200);
    expect(names(res.body.data)).toEqual([
      "Alice Landmine Press",
      "Barbell Back Squat",
      "Barbell Bench Press",
      "Plank",
      "Push-Up",
      "Triceps Pushdown",
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 6, totalPages: 1 });
    const custom = res.body.data.find((e: ExerciseDto) => e.name === "Alice Landmine Press");
    expect(custom.isCustom).toBe(true);
  });

  it("searches by name (case-insensitive) and filters by primary muscle, equipment, type", async () => {
    const { client } = await signUpVerifiedUser(app);
    const get = async (query: string) =>
      names((await client.get(`/api/v1/exercises?${query}`).expect(200)).body.data);

    expect(await get("search=PRESS")).toEqual(["Barbell Bench Press"]);
    // Bench works triceps only as a SECONDARY muscle, so it is not in the triceps list.
    expect(await get(`muscleGroupId=${lib.muscles.Triceps}`)).toEqual(["Triceps Pushdown"]);
    expect(await get(`muscleGroupId=${lib.muscles.Chest}`)).toEqual([
      "Barbell Bench Press",
      "Push-Up",
    ]);
    expect(await get("equipment=BARBELL")).toEqual(["Barbell Back Squat", "Barbell Bench Press"]);
    expect(await get("type=DURATION")).toEqual(["Plank"]);
    expect(await get("equipment=BODYWEIGHT&type=BODYWEIGHT_REPS")).toEqual(["Push-Up"]);
    expect(await get("scope=custom")).toEqual([]);
  });

  it("paginates and validates the query", async () => {
    const { client } = await signUpVerifiedUser(app);

    const page2 = await client.get("/api/v1/exercises?limit=2&page=2").expect(200);
    expect(names(page2.body.data)).toEqual(["Plank", "Push-Up"]);
    expect(page2.body.meta).toEqual({ page: 2, limit: 2, total: 5, totalPages: 3 });

    const bad = await client.get("/api/v1/exercises?limit=500&equipment=SPOON");
    expect(bad.status).toBe(422);
    expect(bad.body.errors.map((e: { field: string }) => e.field).sort()).toEqual([
      "query.equipment",
      "query.limit",
    ]);
  });

  it("hides archived exercises from the list but still returns them by id", async () => {
    const { client } = await signUpVerifiedUser(app);
    await prisma.exercise.update({
      where: { id: lib.exercises.plank.id },
      data: { archivedAt: new Date() },
    });

    const list = await client.get("/api/v1/exercises").expect(200);
    expect(names(list.body.data)).not.toContain("Plank");

    const one = await client.get(`/api/v1/exercises/${lib.exercises.plank.id}`).expect(200);
    expect(one.body.data.archivedAt).not.toBeNull();
  });

  it("returns muscles with their roles, primary first", async () => {
    const { client } = await signUpVerifiedUser(app);
    const res = await client.get(`/api/v1/exercises/${lib.exercises.bench.id}`).expect(200);

    expect(res.body.data).toEqual({
      id: lib.exercises.bench.id,
      name: "Barbell Bench Press",
      type: "WEIGHT_REPS",
      equipment: "BARBELL",
      instructions: null,
      isCustom: false,
      archivedAt: null,
      muscles: [
        { id: lib.muscles.Chest, name: "Chest", role: "PRIMARY" },
        { id: lib.muscles["Front Delts"], name: "Front Delts", role: "SECONDARY" },
        { id: lib.muscles.Triceps, name: "Triceps", role: "SECONDARY" },
      ],
    });
  });

  it("lists muscle groups for the filter chips", async () => {
    const { client } = await signUpVerifiedUser(app);
    const res = await client.get("/api/v1/muscle-groups").expect(200);
    expect(res.body.data.map((m: { name: string }) => m.name)).toEqual(
      expect.arrayContaining(["Abs", "Chest", "Front Delts", "Quads", "Triceps"]),
    );
  });
});

describe("custom exercises", () => {
  it("creates a custom exercise owned by me; ownerId in the body is ignored", async () => {
    const alice = await signUpVerifiedUser(app);
    const bob = await signUpVerifiedUser(app);

    const res = await alice.client.post("/api/v1/exercises").send({
      name: "  Landmine Press  ",
      type: "WEIGHT_REPS",
      equipment: "OTHER",
      instructions: "Press the bar end up and forward.",
      muscles: [{ muscleGroupId: lib.muscles["Front Delts"], role: "PRIMARY" }],
      ownerId: bob.user.id, // must be ignored
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: "Landmine Press",
      isCustom: true,
      muscles: [{ name: "Front Delts", role: "PRIMARY" }],
    });
    const row = await prisma.exercise.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.ownerId).toBe(alice.user.id);
  });

  it("rejects a duplicate name (409), unknown muscle groups and duplicate muscles (422)", async () => {
    const { client } = await signUpVerifiedUser(app);
    const body = { name: "Landmine Press", type: "WEIGHT_REPS", equipment: "OTHER" };
    await client.post("/api/v1/exercises").send(body).expect(201);

    const dup = await client.post("/api/v1/exercises").send(body);
    expect(dup.status).toBe(409);
    expect(dup.body.message).toBe("An exercise with this name already exists");

    const unknown = await client.post("/api/v1/exercises").send({
      ...body,
      name: "Other",
      muscles: [{ muscleGroupId: "does-not-exist", role: "PRIMARY" }],
    });
    expect(unknown.status).toBe(422);
    expect(unknown.body.errors).toEqual([
      { field: "body.muscles.0.muscleGroupId", message: "Unknown muscle group" },
    ]);

    const twice = await client.post("/api/v1/exercises").send({
      ...body,
      name: "Other",
      muscles: [
        { muscleGroupId: lib.muscles.Chest, role: "PRIMARY" },
        { muscleGroupId: lib.muscles.Chest, role: "SECONDARY" },
      ],
    });
    expect(twice.status).toBe(422);
  });

  it("another user's custom exercise is 404 for GET, PATCH and DELETE", async () => {
    const alice = await signUpVerifiedUser(app);
    const bob = await signUpVerifiedUser(app);
    const created = await alice.client
      .post("/api/v1/exercises")
      .send({ name: "Alice Only", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);
    const id = created.body.data.id as string;

    await bob.client.get(`/api/v1/exercises/${id}`).expect(404);
    await bob.client.patch(`/api/v1/exercises/${id}`).send({ name: "Hacked" }).expect(404);
    await bob.client.delete(`/api/v1/exercises/${id}`).expect(404);

    const row = await prisma.exercise.findUniqueOrThrow({ where: { id } });
    expect(row.name).toBe("Alice Only");
  });

  it("a normal user cannot edit or delete a shared exercise (403)", async () => {
    const { client } = await signUpVerifiedUser(app);
    const id = lib.exercises.bench.id;

    const patch = await client.patch(`/api/v1/exercises/${id}`).send({ name: "Mine now" });
    expect(patch.status).toBe(403);
    await client.delete(`/api/v1/exercises/${id}`).expect(403);
  });

  it("updates my custom exercise; muscles, when sent, replace the list", async () => {
    const { client } = await signUpVerifiedUser(app);
    const created = await client
      .post("/api/v1/exercises")
      .send({
        name: "Cable Press",
        type: "WEIGHT_REPS",
        equipment: "CABLE",
        muscles: [{ muscleGroupId: lib.muscles.Chest, role: "PRIMARY" }],
      })
      .expect(201);
    const id = created.body.data.id as string;

    const renamed = await client
      .patch(`/api/v1/exercises/${id}`)
      .send({ name: "Standing Cable Press" });
    expect(renamed.body.data.muscles).toHaveLength(1); // untouched

    const res = await client
      .patch(`/api/v1/exercises/${id}`)
      .send({ muscles: [{ muscleGroupId: lib.muscles.Triceps, role: "PRIMARY" }] });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: "Standing Cable Press",
      muscles: [{ name: "Triceps", role: "PRIMARY" }],
    });

    await client.patch(`/api/v1/exercises/${id}`).send({}).expect(422);
  });

  it("deletes an unused custom exercise, but archives one used in a workout", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    const make = async (name: string) =>
      (
        await client
          .post("/api/v1/exercises")
          .send({ name, type: "WEIGHT_REPS", equipment: "OTHER" })
          .expect(201)
      ).body.data.id as string;
    const unused = await make("Never Used");
    const used = await make("Used Once");
    await prisma.workout.create({
      data: {
        userId: user.id,
        name: "Old workout",
        status: "COMPLETED",
        exercises: { create: [{ exerciseId: used, position: 0 }] },
      },
    });

    const del = await client.delete(`/api/v1/exercises/${unused}`).expect(200);
    expect(del.body).toEqual({
      success: true,
      message: "Exercise deleted",
      data: { archived: false },
    });
    await client.get(`/api/v1/exercises/${unused}`).expect(404);

    const arch = await client.delete(`/api/v1/exercises/${used}`).expect(200);
    expect(arch.body.data).toEqual({ archived: true });
    expect(
      (await client.get(`/api/v1/exercises/${used}`).expect(200)).body.data.archivedAt,
    ).not.toBeNull();
    const list = await client.get("/api/v1/exercises?scope=custom").expect(200);
    expect(names(list.body.data)).toEqual([]);
    expect(await prisma.workoutExercise.count({ where: { exerciseId: used } })).toBe(1);
  });
});

describe("admin: shared exercise library", () => {
  const body = { name: "Hip Thrust Machine", type: "WEIGHT_REPS", equipment: "MACHINE" };

  it("normal users get 403 on every admin route", async () => {
    const { client } = await signUpVerifiedUser(app);
    const id = lib.exercises.bench.id;

    await client.post("/api/v1/admin/exercises").send(body).expect(403);
    await client.patch(`/api/v1/admin/exercises/${id}`).send({ name: "x" }).expect(403);
    await client.post(`/api/v1/admin/exercises/${id}/archive`).expect(403);
    expect(await prisma.exercise.count({ where: { name: body.name } })).toBe(0);
  });

  it("an admin creates, edits, archives and restores shared exercises everyone sees", async () => {
    const admin = await signUpAdmin(app);
    const someone = await signUpVerifiedUser(app);

    const created = await admin.client.post("/api/v1/admin/exercises").send(body).expect(201);
    const id = created.body.data.id as string;
    expect(created.body.data.isCustom).toBe(false);
    expect(
      names((await someone.client.get("/api/v1/exercises?equipment=MACHINE")).body.data),
    ).toEqual(["Hip Thrust Machine"]);

    const edited = await admin.client
      .patch(`/api/v1/admin/exercises/${id}`)
      .send({ instructions: "Drive the hips up." })
      .expect(200);
    expect(edited.body.data.instructions).toBe("Drive the hips up.");

    await admin.client.post(`/api/v1/admin/exercises/${id}/archive`).expect(200);
    expect((await someone.client.get("/api/v1/exercises?equipment=MACHINE")).body.data).toEqual([]);

    await admin.client.post(`/api/v1/admin/exercises/${id}/restore`).expect(200);
    expect(
      (await someone.client.get("/api/v1/exercises?equipment=MACHINE")).body.data,
    ).toHaveLength(1);

    // Shared names are unique too.
    await admin.client.post("/api/v1/admin/exercises").send(body).expect(409);
  });

  it("the admin routes only touch shared exercises, never a user's custom one", async () => {
    const admin = await signUpAdmin(app);
    const user = await signUpVerifiedUser(app);
    const custom = await user.client
      .post("/api/v1/exercises")
      .send({ name: "Private Move", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);

    await admin.client
      .patch(`/api/v1/admin/exercises/${custom.body.data.id}`)
      .send({ name: "Changed" })
      .expect(404);
  });
});
