import type {
  BodyWeightEntryDto,
  CalendarMonthDto,
  ExerciseStatsDto,
  MuscleVolumeWeekDto,
  StatsOverviewDto,
} from "@aurafit/shared";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { recomputePersonalRecords } from "../src/services/personalRecord.service.js";
import { type Browser, resetDatabase, signUpVerifiedUser } from "./helpers/auth.js";
import { type Library, seedLibrary } from "./helpers/fixtures.js";

const app = createApp();
let lib: Library;

beforeEach(async () => {
  await resetDatabase();
  lib = await seedLibrary();
});

type SetSpec = [
  type: "WARMUP" | "WORKING" | "DROP",
  weightKg: number | null,
  reps: number | null,
  durationSeconds?: number,
];

/** A workout written straight to the database, so every number is known. */
async function makeWorkout(
  userId: string,
  startedAt: string,
  minutes: number,
  exercises: Array<{ exerciseId: string; sets: SetSpec[] }>,
  options: { status?: "COMPLETED" | "IN_PROGRESS" | "DISCARDED"; name?: string } = {},
) {
  const start = new Date(startedAt);
  const status = options.status ?? "COMPLETED";
  return prisma.workout.create({
    data: {
      userId,
      name: options.name ?? "Workout",
      status,
      startedAt: start,
      finishedAt: status === "IN_PROGRESS" ? null : new Date(start.getTime() + minutes * 60_000),
      exercises: {
        create: exercises.map((e, position) => ({
          exerciseId: e.exerciseId,
          position,
          sets: {
            create: e.sets.map(([setType, weightKg, reps, durationSeconds], i) => ({
              position: i,
              setType,
              weightKg,
              reps,
              durationSeconds: durationSeconds ?? null,
              completedAt: new Date(start.getTime() + (i + 1) * 60_000),
            })),
          },
        })),
      },
    },
  });
}

/**
 * The hand-made dataset, for a user in Asia/Dhaka (UTC+6, no daylight saving).
 *
 * | # | UTC start          | local date | min | sets                                          |
 * | 1 | 2026-11-03 12:00   | Tue Nov 3  | 60  | bench 40×5 warm-up, 60×10, 60×10, 40×8 drop; pushdown 20×12 ×2 |
 * | 2 | 2026-11-05 12:00   | Thu Nov 5  | 45  | squat 100×5 ×3                                |
 * | 3 | 2026-11-15 19:00   | Mon Nov 16 | 30  | bench 62.5×8 (Sunday in UTC!)                 |
 * | 4 | 2026-11-30 19:00   | Tue Dec 1  | 40  | plank 60 s ×2 (November in UTC!)              |
 * Plus a workout in progress, a discarded one, and another user's workout: none count.
 */
async function seedDataset() {
  const owner = await signUpVerifiedUser(app);
  await owner.client.patch("/api/v1/me/settings").send({ timezone: "Asia/Dhaka" }).expect(200);
  const { bench, squat, pushdown, plank } = lib.exercises;
  const id = owner.user.id;

  const w1 = await makeWorkout(id, "2026-11-03T12:00:00Z", 60, [
    {
      exerciseId: bench.id,
      sets: [
        ["WARMUP", 40, 5],
        ["WORKING", 60, 10],
        ["WORKING", 60, 10],
        ["DROP", 40, 8],
      ],
    },
    {
      exerciseId: pushdown.id,
      sets: [
        ["WORKING", 20, 12],
        ["WORKING", 20, 12],
      ],
    },
  ]);
  const w2 = await makeWorkout(id, "2026-11-05T12:00:00Z", 45, [
    {
      exerciseId: squat.id,
      sets: [
        ["WORKING", 100, 5],
        ["WORKING", 100, 5],
        ["WORKING", 100, 5],
      ],
    },
  ]);
  const w3 = await makeWorkout(id, "2026-11-15T19:00:00Z", 30, [
    { exerciseId: bench.id, sets: [["WORKING", 62.5, 8]] },
  ]);
  const w4 = await makeWorkout(id, "2026-11-30T19:00:00Z", 40, [
    {
      exerciseId: plank.id,
      sets: [
        ["WORKING", null, null, 60],
        ["WORKING", null, null, 60],
      ],
    },
  ]);
  await makeWorkout(
    id,
    "2026-11-10T12:00:00Z",
    30,
    [{ exerciseId: bench.id, sets: [["WORKING", 200, 10]] }],
    {
      status: "DISCARDED",
    },
  );
  await makeWorkout(
    id,
    "2026-11-12T12:00:00Z",
    30,
    [{ exerciseId: bench.id, sets: [["WORKING", 200, 10]] }],
    {
      status: "IN_PROGRESS",
    },
  );
  const other = await signUpVerifiedUser(app);
  await makeWorkout(other.user.id, "2026-11-04T12:00:00Z", 90, [
    { exerciseId: bench.id, sets: [["WORKING", 150, 10]] },
  ]);

  await recomputePersonalRecords(prisma, id, [bench.id, squat.id, pushdown.id, plank.id]);
  await recomputePersonalRecords(prisma, other.user.id, [bench.id]);
  return { ...owner, other, w1, w2, w3, w4 };
}

const NOVEMBER = "/api/v1/stats/overview?range=custom&from=2026-11-01&to=2026-11-30";

describe("stats require login", () => {
  it("returns 401 without a session", async () => {
    await request(app).get("/api/v1/stats/overview").expect(401);
    await request(app).get("/api/v1/body-weight").expect(401);
    await request(app).get("/api/v1/me/export").expect(401);
  });
});

describe("overview", () => {
  it("numbers match the hand-made dataset, in the user's timezone", async () => {
    const { client, w3 } = await seedDataset();
    const res = await client.get(NOVEMBER).expect(200);
    const data = res.body.data as StatsOverviewDto;

    expect(data).toMatchObject({
      range: { from: "2026-11-01", to: "2026-11-30" },
      timezone: "Asia/Dhaka",
      workoutCount: 3, // #4 is December 1 in Dhaka
      totalDurationSeconds: (60 + 45 + 30) * 60,
      // bench 600 + 600 + drop 320, pushdown 240 × 2, squat 500 × 3, bench 62.5 × 8 (warm-up excluded)
      totalVolumeKg: 1520 + 480 + 1500 + 500,
      setCount: 9,
      longestStreakWeeks: 1, // weeks of Nov 2, Nov 16, Nov 30: never two in a row
    });
    expect(data.recentPersonalRecords).toEqual([
      expect.objectContaining({
        exerciseName: "Barbell Bench Press",
        type: "MAX_WEIGHT",
        value: 62.5,
        previousValue: 60,
        workoutId: w3.id,
      }),
    ]);
  });

  it("ranges filter correctly", async () => {
    const { client } = await seedDataset();
    const get = async (query: string) =>
      (await client.get(`/api/v1/stats/overview?${query}`).expect(200)).body
        .data as StatsOverviewDto;

    expect((await get("range=custom&from=2026-11-04&to=2026-11-16")).workoutCount).toBe(2); // #2, #3
    expect((await get("range=custom&from=2026-11-16&to=2026-11-16")).workoutCount).toBe(1); // #3 only
    expect((await get("range=custom&from=2026-11-15&to=2026-11-15")).workoutCount).toBe(0); // UTC day of #3
    expect((await get("range=custom&from=2026-12-01&to=2026-12-01")).workoutCount).toBe(1); // #4
    const empty = await get("range=custom&from=2026-10-01&to=2026-10-31");
    expect(empty).toMatchObject({
      workoutCount: 0,
      totalVolumeKg: 0,
      setCount: 0,
      totalDurationSeconds: 0,
    });
    expect(empty.recentPersonalRecords).toEqual([]);
  });

  it("the same data in UTC lands on different days", async () => {
    const { client } = await seedDataset();
    await client.patch("/api/v1/me/settings").send({ timezone: "UTC" }).expect(200);
    const data = (await client.get(NOVEMBER).expect(200)).body.data as StatsOverviewDto;
    expect(data.workoutCount).toBe(4);
    expect(data.timezone).toBe("UTC");
  });

  it("presets resolve around today and default to this week", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    await makeWorkout(user.id, new Date(Date.now() - 60 * 60_000).toISOString(), 30, [
      { exerciseId: lib.exercises.bench.id, sets: [["WORKING", 60, 10]] },
    ]);
    for (const range of ["week", "month", "3m", "year"]) {
      const data = (await client.get(`/api/v1/stats/overview?range=${range}`).expect(200)).body
        .data as StatsOverviewDto;
      // An hour ago is in this period, unless the period just started (e.g. Monday 00:30).
      expect(data.workoutCount, range).toBeLessThanOrEqual(1);
      expect(data.range.from <= data.range.to).toBe(true);
    }
    const byDefault = (await client.get("/api/v1/stats/overview").expect(200)).body.data;
    const week = (await client.get("/api/v1/stats/overview?range=week").expect(200)).body.data;
    expect(byDefault.range).toEqual(week.range);
  });

  it("current streak counts back from this week (or last week)", async () => {
    const { client, user } = await signUpVerifiedUser(app);
    const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
    for (const d of [7, 14, 21, 42]) {
      await makeWorkout(user.id, daysAgo(d), 30, [
        { exerciseId: lib.exercises.squat.id, sets: [["WORKING", 60, 5]] },
      ]);
    }
    let data = (await client.get("/api/v1/stats/overview").expect(200)).body
      .data as StatsOverviewDto;
    expect(data).toMatchObject({ currentStreakWeeks: 3, longestStreakWeeks: 3 });

    await makeWorkout(user.id, daysAgo(0), 30, [
      { exerciseId: lib.exercises.squat.id, sets: [["WORKING", 60, 5]] },
    ]);
    data = (await client.get("/api/v1/stats/overview").expect(200)).body.data as StatsOverviewDto;
    expect(data).toMatchObject({ currentStreakWeeks: 4, longestStreakWeeks: 4 });
  });

  it("rejects bad ranges", async () => {
    const { client } = await signUpVerifiedUser(app);
    await client.get("/api/v1/stats/overview?range=custom").expect(422);
    await client
      .get("/api/v1/stats/overview?range=custom&from=2026-11-10&to=2026-11-01")
      .expect(422);
    await client.get("/api/v1/stats/overview?range=week&from=2026-11-01").expect(422);
    await client.get("/api/v1/stats/overview?range=decade").expect(422);
    await client
      .get("/api/v1/stats/overview?range=custom&from=2020-01-01&to=2026-11-01")
      .expect(422);
  });
});

describe("weekly sets per muscle", () => {
  it("counts working sets: 1 per primary muscle, 0.5 per secondary", async () => {
    const { client } = await seedDataset();
    // Any day of the week works; Wednesday Nov 4 → the week of Monday Nov 2.
    const res = await client.get("/api/v1/stats/muscle-volume?weekStart=2026-11-04").expect(200);
    const data = res.body.data as MuscleVolumeWeekDto;
    expect(data).toMatchObject({
      weekStart: "2026-11-02",
      weekEnd: "2026-11-08",
      timezone: "Asia/Dhaka",
    });
    expect(data.muscles.map((m) => [m.name, m.sets, m.primarySets, m.secondarySets])).toEqual([
      ["Quads", 3, 3, 0], // squat ×3
      ["Triceps", 3, 2, 2], // pushdown ×2 (primary) + bench ×2 (secondary)
      ["Chest", 2, 2, 0], // bench ×2; the warm-up and the drop set are not hard sets
      ["Front Delts", 1, 0, 2],
      ["Abs", 0, 0, 0], // shown, so the gap is visible
    ]);
  });

  it("uses local weeks: the Sunday-evening (UTC) workout counts in the next week", async () => {
    const { client } = await seedDataset();
    const week = (await client.get("/api/v1/stats/muscle-volume?weekStart=2026-11-16").expect(200))
      .body.data as MuscleVolumeWeekDto;
    expect(week.muscles.find((m) => m.name === "Chest")?.sets).toBe(1);
    const before = (
      await client.get("/api/v1/stats/muscle-volume?weekStart=2026-11-09").expect(200)
    ).body.data as MuscleVolumeWeekDto;
    expect(before.muscles.every((m) => m.sets === 0)).toBe(true);
  });
});

describe("exercise progress", () => {
  it("series per workout, bests, all PRs and last sessions", async () => {
    const { client, w1, w3 } = await seedDataset();
    const res = await client.get(`/api/v1/stats/exercises/${lib.exercises.bench.id}`).expect(200);
    const data = res.body.data as ExerciseStatsDto;

    expect(data.exercise).toMatchObject({ name: "Barbell Bench Press", type: "WEIGHT_REPS" });
    expect(data.range).toBeNull();
    expect(data.series).toEqual([
      expect.objectContaining({
        workoutId: w1.id,
        date: "2026-11-03",
        bestE1rmKg: 80, // 60 × (1 + 10/30)
        topWeightKg: 60,
        volumeKg: 1520, // drop set included, warm-up not
        workingSets: 2,
        bestReps: 10,
        totalReps: 28,
      }),
      expect.objectContaining({
        workoutId: w3.id,
        date: "2026-11-16",
        bestE1rmKg: 79.17,
        topWeightKg: 62.5,
        volumeKg: 500,
      }),
    ]);

    expect(data.bests.map((b) => [b.type, b.value, b.weightKg])).toEqual([
      ["MAX_WEIGHT", 62.5, null],
      ["E1RM", 80, null],
      ["SET_VOLUME", 600, null],
      ["MAX_REPS_AT_WEIGHT", 8, 62.5],
      ["MAX_REPS_AT_WEIGHT", 10, 60],
    ]);
    // Newest first; baselines included (previousValue null).
    expect(data.personalRecords[0]).toMatchObject({
      type: "MAX_WEIGHT",
      value: 62.5,
      previousValue: 60,
    });
    expect(data.personalRecords.filter((r) => r.previousValue === null)).toHaveLength(5);

    expect(data.lastSessions.map((s) => [s.workoutId, s.date, s.sets.length])).toEqual([
      [w3.id, "2026-11-16", 1],
      [w1.id, "2026-11-03", 4],
    ]);
    // The other user's 150 kg bench is nowhere.
    expect(JSON.stringify(data)).not.toContain("150");
  });

  it("filters the series by range", async () => {
    const { client, w3 } = await seedDataset();
    const res = await client
      .get(
        `/api/v1/stats/exercises/${lib.exercises.bench.id}?range=custom&from=2026-11-10&to=2026-11-30`,
      )
      .expect(200);
    const data = res.body.data as ExerciseStatsDto;
    expect(data.range).toEqual({ from: "2026-11-10", to: "2026-11-30" });
    expect(data.series.map((p) => p.workoutId)).toEqual([w3.id]);
  });

  it("timed exercises report durations", async () => {
    const { client } = await seedDataset();
    const data = (await client.get(`/api/v1/stats/exercises/${lib.exercises.plank.id}`).expect(200))
      .body.data as ExerciseStatsDto;
    expect(data.series).toEqual([
      expect.objectContaining({
        date: "2026-12-01",
        bestE1rmKg: null,
        topWeightKg: null,
        volumeKg: 0,
        bestDurationSeconds: 60,
        totalDurationSeconds: 120,
      }),
    ]);
    expect(data.bests).toEqual([]);
  });

  it("404 for another user's custom exercise", async () => {
    const { client, other } = await seedDataset();
    const custom = await other.client
      .post("/api/v1/exercises")
      .send({ name: "Secret Curl", type: "WEIGHT_REPS", equipment: "DUMBBELL" })
      .expect(201);
    await client.get(`/api/v1/stats/exercises/${custom.body.data.id}`).expect(404);
  });
});

describe("trained exercises", () => {
  it("lists my logged exercises, most recent first, finished workouts only", async () => {
    const { client, other } = await seedDataset();
    const res = await client.get("/api/v1/stats/exercises").expect(200);
    expect(res.body.data).toEqual([
      expect.objectContaining({ name: "Plank", sessionCount: 1, type: "DURATION" }),
      expect.objectContaining({
        name: "Barbell Bench Press",
        sessionCount: 2,
        lastPerformedAt: "2026-11-15T19:00:00.000Z",
      }),
      expect.objectContaining({ name: "Barbell Back Squat", sessionCount: 1 }),
      expect.objectContaining({ name: "Triceps Pushdown", sessionCount: 1 }),
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 4, totalPages: 1 });

    const page2 = await client.get("/api/v1/stats/exercises?limit=3&page=2").expect(200);
    expect(page2.body.data.map((e: { name: string }) => e.name)).toEqual(["Triceps Pushdown"]);

    const search = await client.get("/api/v1/stats/exercises?search=BARBELL%20b").expect(200);
    expect(search.body.data.map((e: { name: string }) => e.name)).toEqual([
      "Barbell Bench Press",
      "Barbell Back Squat",
    ]);
    // "%" is matched literally, not as a wildcard.
    const literal = await client.get("/api/v1/stats/exercises?search=%25").expect(200);
    expect(literal.body.data).toEqual([]);

    const theirs = await other.client.get("/api/v1/stats/exercises").expect(200);
    expect(theirs.body.data.map((e: { name: string }) => e.name)).toEqual(["Barbell Bench Press"]);
  });

  it("is empty for a new user", async () => {
    const { client } = await signUpVerifiedUser(app);
    const res = await client.get("/api/v1/stats/exercises").expect(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });
});

describe("calendar", () => {
  it("lists the days with workouts in the user's month", async () => {
    const { client, w1, w2, w3, w4 } = await seedDataset();
    let data = (await client.get("/api/v1/stats/calendar?month=2026-11").expect(200)).body
      .data as CalendarMonthDto;
    expect(data.month).toBe("2026-11");
    expect(data.days.map((d) => [d.date, d.workouts.map((w) => w.id)])).toEqual([
      ["2026-11-03", [w1.id]],
      ["2026-11-05", [w2.id]],
      ["2026-11-16", [w3.id]],
    ]);
    data = (await client.get("/api/v1/stats/calendar?month=2026-12").expect(200)).body
      .data as CalendarMonthDto;
    expect(data.days.map((d) => d.date)).toEqual(["2026-12-01"]);
    expect(data.days[0]!.workouts[0]!.id).toBe(w4.id);

    await client.get("/api/v1/stats/calendar?month=2026-13").expect(422);
  });
});

// ─── Body weight ─────────────────────────────────────────────────────────────

async function addWeight(client: Browser, date: string, weightKg: number) {
  const res = await client.post("/api/v1/body-weight").send({ date, weightKg });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body.data as BodyWeightEntryDto;
}

describe("body weight", () => {
  it("create, read, update, delete", async () => {
    const { client } = await signUpVerifiedUser(app);
    const entry = await addWeight(client, "2026-11-01", 80.4);
    expect(entry).toMatchObject({ date: "2026-11-01", weightKg: 80.4 });

    expect((await client.get(`/api/v1/body-weight/${entry.id}`).expect(200)).body.data).toEqual(
      entry,
    );
    const updated = await client
      .patch(`/api/v1/body-weight/${entry.id}`)
      .send({ weightKg: 79.9 })
      .expect(200);
    expect(updated.body.data).toMatchObject({ date: "2026-11-01", weightKg: 79.9 });

    await client.delete(`/api/v1/body-weight/${entry.id}`).expect(200);
    await client.get(`/api/v1/body-weight/${entry.id}`).expect(404);
  });

  it("one entry per day, no future dates, sane values", async () => {
    const { client } = await signUpVerifiedUser(app);
    await addWeight(client, "2026-11-01", 80);
    const dup = await client
      .post("/api/v1/body-weight")
      .send({ date: "2026-11-01", weightKg: 81 })
      .expect(409);
    expect(dup.body.message).toMatch(/already logged/);

    const other = await addWeight(client, "2026-11-02", 80);
    await client.patch(`/api/v1/body-weight/${other.id}`).send({ date: "2026-11-01" }).expect(409);

    const future = await client
      .post("/api/v1/body-weight")
      .send({ date: "2099-01-01", weightKg: 80 })
      .expect(422);
    expect(future.body.errors).toEqual([
      { field: "body.date", message: "The date cannot be in the future" },
    ]);
    await client.post("/api/v1/body-weight").send({ date: "2026-11-03", weightKg: 5 }).expect(422);
    await client.post("/api/v1/body-weight").send({ date: "11/03/2026", weightKg: 80 }).expect(422);
  });

  it("another user's entry is not found", async () => {
    const a = await signUpVerifiedUser(app);
    const b = await signUpVerifiedUser(app);
    const entry = await addWeight(a.client, "2026-11-01", 80);
    await b.client.get(`/api/v1/body-weight/${entry.id}`).expect(404);
    await b.client.patch(`/api/v1/body-weight/${entry.id}`).send({ weightKg: 1 }).expect(422);
    await b.client.patch(`/api/v1/body-weight/${entry.id}`).send({ weightKg: 70 }).expect(404);
    await b.client.delete(`/api/v1/body-weight/${entry.id}`).expect(404);
    expect((await b.client.get("/api/v1/body-weight").expect(200)).body.data).toEqual([]);
    expect(
      (await prisma.bodyWeightEntry.findUnique({ where: { id: entry.id } }))?.weightKg.toNumber(),
    ).toBe(80);
  });

  it("lists newest first, paginated, with date filters", async () => {
    const { client } = await signUpVerifiedUser(app);
    for (const [date, kg] of [
      ["2026-11-01", 80],
      ["2026-11-03", 81],
      ["2026-11-08", 79],
      ["2026-11-10", 78],
    ] as const) {
      await addWeight(client, date, kg);
    }
    let res = await client.get("/api/v1/body-weight?limit=3").expect(200);
    expect(res.body.data.map((e: BodyWeightEntryDto) => e.date)).toEqual([
      "2026-11-10",
      "2026-11-08",
      "2026-11-03",
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 3, total: 4, totalPages: 2 });

    res = await client.get("/api/v1/body-weight?from=2026-11-03&to=2026-11-08").expect(200);
    expect(res.body.data.map((e: BodyWeightEntryDto) => e.date)).toEqual([
      "2026-11-08",
      "2026-11-03",
    ]);
  });

  it("trend: 7-day moving average over the range", async () => {
    const { client } = await signUpVerifiedUser(app);
    await addWeight(client, "2026-11-01", 80);
    await addWeight(client, "2026-11-03", 81);
    await addWeight(client, "2026-11-08", 79);
    await addWeight(client, "2026-11-10", 78);
    await addWeight(client, "2026-11-20", 77);

    const res = await client
      .get("/api/v1/body-weight/trend?range=custom&from=2026-11-03&to=2026-11-10")
      .expect(200);
    expect(res.body.data).toEqual({
      range: { from: "2026-11-03", to: "2026-11-10" },
      points: [
        { date: "2026-11-03", weightKg: 81, trendKg: 80.5 }, // uses Nov 1 from before the range
        { date: "2026-11-08", weightKg: 79, trendKg: 80 },
        { date: "2026-11-10", weightKg: 78, trendKg: 78.5 },
      ],
      changeKg: -2,
    });
  });
});

// ─── Settings and export ─────────────────────────────────────────────────────

describe("settings", () => {
  it("updates settings and checks the timezone", async () => {
    const { client } = await signUpVerifiedUser(app);
    const res = await client
      .patch("/api/v1/me/settings")
      .send({
        timezone: "asia/dhaka",
        unit: "LB",
        defaultIncrementKg: 1.25,
        defaultRestSeconds: 90,
      })
      .expect(200);
    expect(res.body.data).toEqual({
      unit: "LB",
      defaultIncrementKg: 1.25,
      defaultRestSeconds: 90,
      theme: "LIGHT",
      timezone: "Asia/Dhaka", // stored in its canonical spelling
    });
    const bad = await client
      .patch("/api/v1/me/settings")
      .send({ timezone: "Mars/Olympus" })
      .expect(422);
    expect(bad.body.errors[0]).toEqual({ field: "body.timezone", message: "Unknown timezone" });
    await client.patch("/api/v1/me/settings").send({}).expect(422);
    await client.patch("/api/v1/me/settings").send({ defaultIncrementKg: 0 }).expect(422);
  });
});

describe("export", () => {
  it("JSON: all of the user's data and none of anyone else's, no secrets", async () => {
    const { client, creds, w1 } = await seedDataset();
    await addWeight(client, "2026-11-01", 80);

    const res = await client.get("/api/v1/me/export").expect(200);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.headers["content-disposition"]).toMatch(
      /^attachment; filename="?aurafit-export-\d{4}-\d{2}-\d{2}\.json"?$/,
    );
    expect(res.headers["cache-control"]).toBe("no-store");

    const data = JSON.parse(res.text);
    expect(data.user.email).toBe(creds.email);
    expect(data.settings.timezone).toBe("Asia/Dhaka");
    expect(data.workouts).toHaveLength(5); // 4 finished + 1 in progress; discarded left out
    expect(data.workouts[0]).toMatchObject({ id: w1.id, status: "COMPLETED" });
    expect(data.workouts[0].exercises[0].sets).toHaveLength(4);
    expect(data.personalRecords.length).toBeGreaterThan(0);
    expect(data.bodyWeight).toEqual([{ date: "2026-11-01", weightKg: 80 }]);

    expect(res.text).not.toContain(creds.password);
    expect(res.text).not.toMatch(/scrypt|"password"|token/i);
    expect(res.text).not.toContain('"weightKg": 150'); // the other user's set
  });

  it("CSV: one row per completed set of finished workouts, safe for spreadsheets", async () => {
    const { client, user } = await seedDataset();
    await makeWorkout(
      user.id,
      "2026-11-20T12:00:00Z",
      30,
      [{ exerciseId: lib.exercises.squat.id, sets: [["WORKING", 50, 5]] }],
      {
        name: '=HYPERLINK("http://evil")',
      },
    );

    const res = await client.get("/api/v1/me/export?format=csv").expect(200);
    expect(res.headers["content-type"]).toMatch(/text\/csv/);
    expect(res.headers["content-disposition"]).toMatch(/\.csv"?$/);

    const lines = res.text.trimEnd().split("\r\n");
    expect(lines[0]).toBe(
      "date,workout,workout_id,started_at,exercise,exercise_type,set_number,set_type,weight_kg,reps,duration_seconds,distance_meters,rpe,completed_at",
    );
    // 6 (#1) + 3 (#2) + 1 (#3) + 2 (#4) + 1 (new) sets; in-progress and discarded left out
    expect(lines).toHaveLength(1 + 13);
    expect(lines[1]).toMatch(
      /^2026-11-03,Workout,.*,Barbell Bench Press,WEIGHT_REPS,1,WARMUP,40,5,,,,/,
    );
    expect(lines.find((l) => l.startsWith("2026-12-01"))).toMatch(
      /Plank,DURATION,1,WORKING,,,60,,,/,
    );
    expect(res.text).toContain('"\'=HYPERLINK(""http://evil"")"');

    await client.get("/api/v1/me/export?format=xml").expect(422);
  });
});
