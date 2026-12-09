import type { Express } from "express";
import { prisma } from "../../src/lib/prisma.js";
import { signUpVerifiedUser } from "./auth.js";

/**
 * A small shared library + one starter template. resetDatabase() truncates users
 * with CASCADE, which also empties exercises and routines, so call this after it.
 */
export async function seedLibrary() {
  const muscleNames = ["Chest", "Triceps", "Quads", "Front Delts", "Abs"] as const;
  const muscles = Object.fromEntries(
    await Promise.all(
      muscleNames.map(async (name) => {
        const m = await prisma.muscleGroup.upsert({
          where: { name },
          update: {},
          create: { name },
        });
        return [name, m.id] as const;
      }),
    ),
  ) as Record<(typeof muscleNames)[number], string>;

  const make = (
    name: string,
    type: "WEIGHT_REPS" | "BODYWEIGHT_REPS" | "DURATION",
    equipment: "BARBELL" | "CABLE" | "BODYWEIGHT",
    primary: string[],
    secondary: string[] = [],
  ) =>
    prisma.exercise.create({
      data: {
        name,
        type,
        equipment,
        muscles: {
          create: [
            ...primary.map((id) => ({ muscleGroupId: id, role: "PRIMARY" as const })),
            ...secondary.map((id) => ({ muscleGroupId: id, role: "SECONDARY" as const })),
          ],
        },
      },
    });

  const bench = await make(
    "Barbell Bench Press",
    "WEIGHT_REPS",
    "BARBELL",
    [muscles.Chest],
    [muscles.Triceps, muscles["Front Delts"]],
  );
  const squat = await make("Barbell Back Squat", "WEIGHT_REPS", "BARBELL", [muscles.Quads]);
  const pushUp = await make("Push-Up", "BODYWEIGHT_REPS", "BODYWEIGHT", [muscles.Chest]);
  const pushdown = await make("Triceps Pushdown", "WEIGHT_REPS", "CABLE", [muscles.Triceps]);
  const plank = await make("Plank", "DURATION", "BODYWEIGHT", [muscles.Abs]);

  const template = await prisma.routine.create({
    data: {
      name: "Push",
      notes: "Starter template.",
      isTemplate: true,
      exercises: {
        create: [
          {
            exerciseId: bench.id,
            position: 0,
            targetSets: 3,
            repMin: 6,
            repMax: 10,
            incrementKg: 2.5,
            restSeconds: 150,
          },
          {
            exerciseId: pushdown.id,
            position: 1,
            targetSets: 3,
            repMin: 10,
            repMax: 15,
            incrementKg: 1.25,
            restSeconds: 60,
          },
        ],
      },
    },
  });

  return { muscles, exercises: { bench, squat, pushUp, pushdown, plank }, template };
}

export type Library = Awaited<ReturnType<typeof seedLibrary>>;

/** A verified, logged-in user promoted to ADMIN (role is read from the DB per request). */
export async function signUpAdmin(app: Express) {
  const admin = await signUpVerifiedUser(app);
  await prisma.user.update({ where: { id: admin.user.id }, data: { role: "ADMIN" } });
  return admin;
}

/** A routine exercise payload with sensible defaults. */
export function target(exerciseId: string, overrides: Record<string, unknown> = {}) {
  return {
    exerciseId,
    targetSets: 3,
    repMin: 8,
    repMax: 12,
    incrementKg: 2.5,
    restSeconds: 90,
    ...overrides,
  };
}
