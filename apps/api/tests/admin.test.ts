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

describe("admin endpoints are admin only", () => {
  it.each([
    ["get", "/api/v1/admin/users"],
    ["get", "/api/v1/admin/overview"],
    ["get", "/api/v1/admin/users/abc"],
    ["get", "/api/v1/admin/users/abc/stats/overview"],
    ["get", "/api/v1/admin/users/abc/workouts"],
    ["get", "/api/v1/admin/users/abc/workouts/xyz"],
    ["get", "/api/v1/admin/users/abc/body-weight/trend"],
    ["get", "/api/v1/admin/exercises"],
    ["post", "/api/v1/admin/users/abc/suspend"],
    ["post", "/api/v1/admin/users/abc/unsuspend"],
  ] as const)("%s %s: 401 logged out, 403 for a normal user", async (method, path) => {
    expect((await request(app)[method](path)).status).toBe(401);
    const { client } = await signUpVerifiedUser(app);
    expect((await client[method](path)).status).toBe(403);
  });
});

describe("GET /api/v1/admin/users", () => {
  it("lists users with search, status filter and pagination", async () => {
    const admin = await signUpAdmin(app);
    const alice = await signUpVerifiedUser(app, {
      name: "Alice Strong",
      email: `alice-${Date.now()}@example.com`,
      password: "correct-horse-battery",
    });
    await signUpVerifiedUser(app);
    await prisma.user.update({ where: { id: alice.user.id }, data: { status: "SUSPENDED" } });

    const all = await admin.client.get("/api/v1/admin/users?limit=2");
    expect(all.status).toBe(200);
    expect(all.body.data).toHaveLength(2);
    expect(all.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(Object.keys(all.body.data[0]).sort()).toEqual(
      [
        "createdAt",
        "email",
        "emailVerified",
        "id",
        "name",
        "role",
        "status",
        "workoutCount",
        "workoutsLast30Days",
        "lastWorkoutAt",
        "lastLoginAt",
        "segment",
      ].sort(),
    );

    const search = await admin.client.get("/api/v1/admin/users?search=ALICE");
    expect(search.body.data.map((u: { id: string }) => u.id)).toEqual([alice.user.id]);

    const byEmail = await admin.client.get(
      `/api/v1/admin/users?search=${encodeURIComponent(alice.creds.email)}`,
    );
    expect(byEmail.body.meta.total).toBe(1);

    const suspended = await admin.client.get("/api/v1/admin/users?status=SUSPENDED");
    expect(suspended.body.data.map((u: { id: string }) => u.id)).toEqual([alice.user.id]);

    const bad = await admin.client.get("/api/v1/admin/users?status=GONE&limit=500");
    expect(bad.status).toBe(422);
  });
});

describe("suspend and unsuspend", () => {
  it("suspends: logs the user out, blocks login, writes a security event", async () => {
    const admin = await signUpAdmin(app);
    const victim = await signUpVerifiedUser(app);
    await victim.client.get("/api/v1/me").expect(200);

    const res = await admin.client
      .post(`/api/v1/admin/users/${victim.user.id}/suspend`)
      .set("User-Agent", "Admin-Browser/2.0");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: victim.user.id, status: "SUSPENDED" });

    expect(await prisma.session.count({ where: { userId: victim.user.id } })).toBe(0);
    expect((await victim.client.get("/api/v1/me")).status).toBe(401);
    const signIn = await victim.client
      .post("/api/v1/auth/sign-in/email")
      .send({ email: victim.creds.email, password: victim.creds.password });
    expect(signIn.status).not.toBe(200);

    const events = await prisma.securityEvent.findMany({
      where: { userId: victim.user.id, type: "ACCOUNT_SUSPENDED" },
    });
    expect(events).toHaveLength(1);
    expect(events[0]?.userAgent).toBe("Admin-Browser/2.0");
    expect(events[0]?.actorId).toBe(admin.user.id);

    // Repeating it is a no-op: no second event.
    await admin.client.post(`/api/v1/admin/users/${victim.user.id}/suspend`).expect(200);
    expect(
      await prisma.securityEvent.count({
        where: { userId: victim.user.id, type: "ACCOUNT_SUSPENDED" },
      }),
    ).toBe(1);
  });

  it("unsuspends: the user can log in again, event recorded", async () => {
    const admin = await signUpAdmin(app);
    const victim = await signUpVerifiedUser(app);
    await admin.client.post(`/api/v1/admin/users/${victim.user.id}/suspend`).expect(200);

    const res = await admin.client.post(`/api/v1/admin/users/${victim.user.id}/unsuspend`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("ACTIVE");
    expect(
      await prisma.securityEvent.count({
        where: { userId: victim.user.id, type: "ACCOUNT_UNSUSPENDED" },
      }),
    ).toBe(1);

    await victim.client
      .post("/api/v1/auth/sign-in/email")
      .send({ email: victim.creds.email, password: victim.creds.password })
      .expect(200);
    await victim.client.get("/api/v1/me").expect(200);
  });

  it("refuses self, other admins and unknown users", async () => {
    const admin = await signUpAdmin(app);
    const other = await signUpAdmin(app);

    expect((await admin.client.post(`/api/v1/admin/users/${admin.user.id}/suspend`)).status).toBe(
      400,
    );
    expect((await admin.client.post(`/api/v1/admin/users/${other.user.id}/suspend`)).status).toBe(
      403,
    );
    expect((await admin.client.post("/api/v1/admin/users/nope/suspend")).status).toBe(404);
    expect(await prisma.user.count({ where: { status: "SUSPENDED" } })).toBe(0);
    expect(await prisma.securityEvent.count({ where: { type: "ACCOUNT_SUSPENDED" } })).toBe(0);
  });
});

describe("GET /api/v1/admin/exercises", () => {
  it("lists only shared exercises, filtered by archive state and search", async () => {
    const admin = await signUpAdmin(app);
    await admin.client
      .post("/api/v1/exercises")
      .send({ name: "Admin Custom Lift", type: "WEIGHT_REPS", equipment: "OTHER" })
      .expect(201);
    await admin.client
      .post(`/api/v1/admin/exercises/${lib.exercises.plank.id}/archive`)
      .expect(200);

    const names = (body: { data: { name: string }[] }) => body.data.map((e) => e.name);

    const active = await admin.client.get("/api/v1/admin/exercises");
    expect(active.status).toBe(200);
    expect(names(active.body)).not.toContain("Admin Custom Lift");
    expect(names(active.body)).not.toContain("Plank");

    const archived = await admin.client.get("/api/v1/admin/exercises?archived=archived");
    expect(names(archived.body)).toEqual(["Plank"]);

    const all = await admin.client.get("/api/v1/admin/exercises?archived=all&search=pl");
    expect(names(all.body)).toEqual(["Plank"]);
  });
});

// ─── Monitoring ──────────────────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;

/** A finished workout `daysAgo` days back with `sets` completed working sets of bench. */
async function finishedWorkout(userId: string, daysAgo: number, sets = 3) {
  const startedAt = new Date(Date.now() - daysAgo * DAY);
  return prisma.workout.create({
    data: {
      userId,
      name: "Bench day",
      status: "COMPLETED",
      startedAt,
      finishedAt: new Date(startedAt.getTime() + 45 * 60 * 1000),
      exercises: {
        create: {
          exerciseId: lib.exercises.bench.id,
          position: 0,
          sets: {
            create: [
              { position: 0, setType: "WARMUP", weightKg: 20, reps: 10, completedAt: startedAt },
              ...Array.from({ length: sets }, (_, i) => ({
                position: i + 1,
                setType: "WORKING" as const,
                weightKg: 50,
                reps: 10,
                completedAt: startedAt,
              })),
            ],
          },
        },
      },
    },
  });
}

describe("GET /api/v1/admin/overview and activity segments", () => {
  it("counts activity in the range, segments every user and ranks the most active", async () => {
    const admin = await signUpAdmin(app);
    const regular = await signUpVerifiedUser(app);
    const casual = await signUpVerifiedUser(app);
    const lapsed = await signUpVerifiedUser(app);
    await signUpVerifiedUser(app); // never trains

    for (const daysAgo of [1, 8, 15, 22]) await finishedWorkout(regular.user.id, daysAgo);
    await finishedWorkout(casual.user.id, 2, 2);
    await finishedWorkout(lapsed.user.id, 40);
    // Not counted: a workout in progress.
    await prisma.workout.create({ data: { userId: casual.user.id, name: "Now" } });

    const res = await admin.client.get("/api/v1/admin/overview?range=7d");
    expect(res.status).toBe(200);
    const o = res.body.data;
    expect(o.range).toBe("7d");
    expect(o.daily).toHaveLength(7);
    expect(o.daily.at(-1).date).toBe(new Date().toISOString().slice(0, 10));
    expect(o.users).toEqual({ total: 5, newInRange: 5, verified: 5, suspended: 0 });
    // In the last 7 days: regular (1 day ago) and casual (2 days ago).
    expect(o.activity).toEqual({ activeUsers: 2, workouts: 2, sets: 5, volumeKg: 2500 });
    expect(o.daily.reduce((n: number, d: { workouts: number }) => n + d.workouts, 0)).toBe(2);
    // Warm-ups are not volume; the admin and one user never trained.
    expect(o.segments).toEqual({ REGULAR: 1, ACTIVE: 1, LAPSED: 1, NEVER: 2 });
    expect(
      o.topUsers.map((u: { id: string; workouts: number; sets: number }) => [
        u.id,
        u.workouts,
        u.sets,
      ]),
    ).toEqual([
      [regular.user.id, 1, 3],
      [casual.user.id, 1, 2],
    ]);

    const month = (await admin.client.get("/api/v1/admin/overview")).body.data;
    expect(month.range).toBe("30d");
    expect(month.activity.workouts).toBe(5);
    expect(month.topUsers[0]).toMatchObject({ id: regular.user.id, workouts: 4, activeDays: 4 });

    await admin.client.get("/api/v1/admin/overview?range=1y").expect(422);
  });

  it("lists users with their activity, filtered by segment and sorted by activity", async () => {
    const admin = await signUpAdmin(app);
    const busy = await signUpVerifiedUser(app);
    const quiet = await signUpVerifiedUser(app);
    for (const daysAgo of [1, 3, 9, 16]) await finishedWorkout(busy.user.id, daysAgo);
    await finishedWorkout(quiet.user.id, 20);

    const active = await admin.client.get("/api/v1/admin/users?sort=most-active");
    expect(active.body.data.map((u: { id: string }) => u.id).slice(0, 2)).toEqual([
      busy.user.id,
      quiet.user.id,
    ]);
    expect(active.body.data[0]).toMatchObject({
      workoutCount: 4,
      workoutsLast30Days: 4,
      segment: "REGULAR",
    });
    expect(active.body.data[0].lastLoginAt).not.toBeNull();

    const lapsed = await admin.client.get("/api/v1/admin/users?segment=LAPSED");
    expect(lapsed.body.data.map((u: { id: string }) => u.id)).toEqual([quiet.user.id]);
    const never = await admin.client.get("/api/v1/admin/users?segment=NEVER");
    expect(never.body.data.map((u: { id: string }) => u.id)).toEqual([admin.user.id]);
  });
});

describe("viewing one user (read-only)", () => {
  it("shows the profile and activity, and logs the view with the admin as actor", async () => {
    const admin = await signUpAdmin(app);
    const user = await signUpVerifiedUser(app);
    await finishedWorkout(user.user.id, 3);

    const res = await admin.client.get(`/api/v1/admin/users/${user.user.id}`);
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.user).toMatchObject({ id: user.user.id, workoutCount: 1, segment: "ACTIVE" });
    expect(d.settings).toMatchObject({ unit: "KG" });
    expect(d.counts).toEqual({
      routines: 0,
      customExercises: 0,
      personalRecords: 0,
      bodyWeightEntries: 0,
    });
    expect(d.activity.activeWeeksLast4).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(d)).not.toMatch(/password|token/i);

    const views = () =>
      prisma.securityEvent.findMany({
        where: { type: "ADMIN_VIEWED_USER", userId: user.user.id },
      });
    expect((await views()).map((e) => e.actorId)).toEqual([admin.user.id]);
    // Looking again straight away does not flood the log.
    await admin.client.get(`/api/v1/admin/users/${user.user.id}`).expect(200);
    expect(await views()).toHaveLength(1);
    // The user's own login shows in the recent events the admin sees.
    expect(d.recentEvents.map((e: { type: string }) => e.type)).toContain("LOGIN");

    await admin.client.get("/api/v1/admin/users/no-such-user").expect(404);
  });

  it("serves the user's own data through the same services, and nothing else", async () => {
    const admin = await signUpAdmin(app);
    const user = await signUpVerifiedUser(app);
    const other = await signUpVerifiedUser(app);
    const workout = await finishedWorkout(user.user.id, 2);
    const otherWorkout = await finishedWorkout(other.user.id, 2);
    await user.client.post("/api/v1/body-weight").send({ date: "2026-01-05", weightKg: 80 });
    const base = `/api/v1/admin/users/${user.user.id}`;

    const list = await admin.client.get(`${base}/workouts`);
    expect(list.body.data.map((w: { id: string }) => w.id)).toEqual([workout.id]);
    const detail = await admin.client.get(`${base}/workouts/${workout.id}`);
    expect(detail.body.data.summary).toMatchObject({ setCount: 3, warmupSetCount: 1 });
    // Another user's workout under this user's URL is not found.
    await admin.client.get(`${base}/workouts/${otherWorkout.id}`).expect(404);

    const overview = await admin.client.get(`${base}/stats/overview?range=3m`);
    expect(overview.body.data.workoutCount).toBe(1);
    // The same numbers the user sees on their own screen.
    const own = await user.client.get("/api/v1/stats/overview?range=3m");
    expect(overview.body.data).toEqual(own.body.data);

    const trained = await admin.client.get(`${base}/stats/exercises`);
    expect(trained.body.data.map((e: { exerciseId: string }) => e.exerciseId)).toEqual([
      lib.exercises.bench.id,
    ]);
    await admin.client.get(`${base}/stats/exercises/${lib.exercises.bench.id}`).expect(200);
    await admin.client.get(`${base}/stats/muscle-volume`).expect(200);
    await admin.client.get(`${base}/stats/calendar`).expect(200);
    await admin.client.get(`${base}/routines`).expect(200);
    const weights = await admin.client.get(`${base}/body-weight`);
    expect(weights.body.data.map((e: { weightKg: number }) => e.weightKg)).toEqual([80]);
    await admin.client.get(`${base}/body-weight/trend?range=year`).expect(200);

    // Read-only: there are no write routes under a viewed user.
    await admin.client.delete(`${base}/workouts/${workout.id}`).expect(404);
    await admin.client.patch(`${base}/workouts/${workout.id}`).send({ name: "x" }).expect(404);
    expect((await prisma.workout.findUniqueOrThrow({ where: { id: workout.id } })).name).toBe(
      "Bench day",
    );

    await admin.client.get("/api/v1/admin/users/no-such-user/workouts").expect(404);
  });
});
