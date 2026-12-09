import type {
  AdminExerciseListQuery,
  ExerciseCreateInput,
  ExerciseDto,
  ExerciseListQuery,
  ExerciseUpdateInput,
  MuscleGroupDto,
} from "@aurafit/shared";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { buildPaginationMeta, toSkipTake } from "../utils/pagination.js";

const exerciseInclude = {
  muscles: {
    include: { muscleGroup: { select: { id: true, name: true } } },
    orderBy: [{ role: "asc" }, { muscleGroup: { name: "asc" } }],
  },
} satisfies Prisma.ExerciseInclude;

type ExerciseWithMuscles = Prisma.ExerciseGetPayload<{ include: typeof exerciseInclude }>;

function toExerciseDto(e: ExerciseWithMuscles): ExerciseDto {
  return {
    id: e.id,
    name: e.name,
    type: e.type,
    equipment: e.equipment,
    instructions: e.instructions,
    isCustom: e.ownerId !== null,
    archivedAt: e.archivedAt?.toISOString() ?? null,
    muscles: e.muscles.map((m) => ({
      id: m.muscleGroup.id,
      name: m.muscleGroup.name,
      role: m.role,
    })),
  };
}

/** What a user may see: the shared library plus their own custom exercises. */
export function visibleTo(userId: string): Prisma.ExerciseWhereInput {
  return { OR: [{ ownerId: null }, { ownerId: userId }] };
}

const notFound = () => AppError.notFound("Exercise not found");

// ─── Reads ──────────────────────────────────────────────────────────────────

export async function listMuscleGroups(): Promise<MuscleGroupDto[]> {
  return prisma.muscleGroup.findMany({
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });
}

export async function listExercises(userId: string, query: ExerciseListQuery) {
  const scope: Prisma.ExerciseWhereInput =
    query.scope === "shared"
      ? { ownerId: null }
      : query.scope === "custom"
        ? { ownerId: userId }
        : visibleTo(userId);

  const where: Prisma.ExerciseWhereInput = {
    AND: [
      scope,
      { archivedAt: null },
      query.search ? { name: { contains: query.search, mode: "insensitive" } } : {},
      query.muscleGroupId
        ? { muscles: { some: { muscleGroupId: query.muscleGroupId, role: "PRIMARY" } } }
        : {},
      query.equipment ? { equipment: query.equipment } : {},
      query.type ? { type: query.type } : {},
    ],
  };

  const [items, total] = await prisma.$transaction([
    prisma.exercise.findMany({
      where,
      include: exerciseInclude,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      ...toSkipTake(query),
    }),
    prisma.exercise.count({ where }),
  ]);
  return { items: items.map(toExerciseDto), meta: buildPaginationMeta(query, total) };
}

/** A shared or own exercise, archived ones included (workout history still shows them). */
export async function getExercise(userId: string, id: string): Promise<ExerciseDto> {
  const exercise = await prisma.exercise.findFirst({
    where: { id, ...visibleTo(userId) },
    include: exerciseInclude,
  });
  if (!exercise) throw notFound();
  return toExerciseDto(exercise);
}

// ─── Writes (shared by user and admin flows) ────────────────────────────────

async function assertMuscleGroupsExist(muscles: { muscleGroupId: string }[] | undefined) {
  if (!muscles?.length) return;
  const ids = muscles.map((m) => m.muscleGroupId);
  const found = await prisma.muscleGroup.findMany({
    where: { id: { in: ids } },
    select: { id: true },
  });
  const known = new Set(found.map((m) => m.id));
  const errors = muscles
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => !known.has(m.muscleGroupId))
    .map(({ i }) => ({
      field: `body.muscles.${i}.muscleGroupId`,
      message: "Unknown muscle group",
    }));
  if (errors.length) throw new AppError(422, "Validation failed", errors);
}

/** Turn the (ownerId, name) unique violations into a clear 409. */
async function withNameConflict<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw AppError.conflict("An exercise with this name already exists");
    }
    throw error;
  }
}

async function createExercise(ownerId: string | null, input: ExerciseCreateInput) {
  await assertMuscleGroupsExist(input.muscles);
  const exercise = await withNameConflict(() =>
    prisma.exercise.create({
      data: {
        ownerId,
        name: input.name,
        type: input.type,
        equipment: input.equipment,
        instructions: input.instructions ?? null,
        muscles: {
          create: input.muscles.map((m) => ({ muscleGroupId: m.muscleGroupId, role: m.role })),
        },
      },
      include: exerciseInclude,
    }),
  );
  return toExerciseDto(exercise);
}

async function updateExercise(id: string, input: ExerciseUpdateInput) {
  await assertMuscleGroupsExist(input.muscles);
  const exercise = await withNameConflict(() =>
    prisma.$transaction(async (tx) => {
      if (input.muscles) {
        await tx.exerciseMuscle.deleteMany({ where: { exerciseId: id } });
        await tx.exerciseMuscle.createMany({
          data: input.muscles.map((m) => ({
            exerciseId: id,
            muscleGroupId: m.muscleGroupId,
            role: m.role,
          })),
        });
      }
      return tx.exercise.update({
        where: { id },
        // Fields picked explicitly: never spread the request body into Prisma.
        data: {
          name: input.name,
          type: input.type,
          equipment: input.equipment,
          instructions: input.instructions,
        },
        include: exerciseInclude,
      });
    }),
  );
  return toExerciseDto(exercise);
}

// ─── User: custom exercises ─────────────────────────────────────────────────

/**
 * The user's own custom exercise, for writing. Another user's exercise is 404 (it
 * does not exist for this user); a shared one is visible but read-only: 403.
 */
async function findOwnCustom(userId: string, id: string) {
  const exercise = await prisma.exercise.findFirst({
    where: { id, ...visibleTo(userId) },
    select: { id: true, ownerId: true, archivedAt: true },
  });
  if (!exercise) throw notFound();
  if (exercise.ownerId !== userId) {
    throw AppError.forbidden("Shared library exercises can only be changed by an admin");
  }
  return exercise;
}

export function createCustomExercise(userId: string, input: ExerciseCreateInput) {
  return createExercise(userId, input);
}

export async function updateCustomExercise(userId: string, id: string, input: ExerciseUpdateInput) {
  await findOwnCustom(userId, id);
  return updateExercise(id, input);
}

/**
 * Delete a custom exercise. If any workout used it, archive it instead so history
 * stays intact; otherwise delete it (it also leaves the user's routines).
 */
export async function deleteCustomExercise(userId: string, id: string) {
  const exercise = await findOwnCustom(userId, id);
  const usedInWorkouts = await prisma.workoutExercise.count({ where: { exerciseId: id } });
  if (usedInWorkouts > 0) {
    if (!exercise.archivedAt) {
      await prisma.exercise.update({ where: { id }, data: { archivedAt: new Date() } });
    }
    return { archived: true };
  }
  await prisma.exercise.delete({ where: { id } });
  return { archived: false };
}

// ─── Admin: shared library ──────────────────────────────────────────────────

async function findShared(id: string) {
  const exercise = await prisma.exercise.findFirst({
    where: { id, ownerId: null },
    select: { id: true },
  });
  if (!exercise) throw notFound();
  return exercise;
}

export function createSharedExercise(input: ExerciseCreateInput) {
  return createExercise(null, input);
}

export async function updateSharedExercise(id: string, input: ExerciseUpdateInput) {
  await findShared(id);
  return updateExercise(id, input);
}

/** Shared exercises are archived, never deleted: people's history refers to them. */
export async function setSharedExerciseArchived(id: string, archived: boolean) {
  await findShared(id);
  const exercise = await prisma.exercise.update({
    where: { id },
    data: { archivedAt: archived ? new Date() : null },
    include: exerciseInclude,
  });
  return toExerciseDto(exercise);
}

/** Admin view of the shared library: archived exercises on request. */
export async function listSharedExercises(query: AdminExerciseListQuery) {
  const where: Prisma.ExerciseWhereInput = {
    AND: [
      { ownerId: null },
      query.archived === "active" ? { archivedAt: null } : {},
      query.archived === "archived" ? { archivedAt: { not: null } } : {},
      query.search ? { name: { contains: query.search, mode: "insensitive" } } : {},
      query.equipment ? { equipment: query.equipment } : {},
      query.type ? { type: query.type } : {},
    ],
  };
  const [items, total] = await prisma.$transaction([
    prisma.exercise.findMany({
      where,
      include: exerciseInclude,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      ...toSkipTake(query),
    }),
    prisma.exercise.count({ where }),
  ]);
  return { items: items.map(toExerciseDto), meta: buildPaginationMeta(query, total) };
}
