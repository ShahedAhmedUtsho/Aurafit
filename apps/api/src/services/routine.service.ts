import type {
  FieldError,
  PaginationQuery,
  RoutineCreateInput,
  RoutineDto,
  RoutineExerciseInput,
  RoutineListQuery,
  RoutineUpdateInput,
} from "@aurafit/shared";
import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { buildPaginationMeta, toSkipTake } from "../utils/pagination.js";
import { visibleTo } from "./exercise.service.js";

const routineInclude = {
  exercises: {
    orderBy: { position: "asc" },
    include: {
      exercise: { select: { id: true, name: true, type: true, equipment: true, archivedAt: true } },
    },
  },
} satisfies Prisma.RoutineInclude;

type RoutineWithExercises = Prisma.RoutineGetPayload<{ include: typeof routineInclude }>;

function toRoutineDto(r: RoutineWithExercises): RoutineDto {
  return {
    id: r.id,
    name: r.name,
    notes: r.notes,
    position: r.position,
    isTemplate: r.isTemplate,
    archivedAt: r.archivedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    exercises: r.exercises.map((re) => ({
      id: re.id,
      position: re.position,
      exercise: { ...re.exercise, archivedAt: re.exercise.archivedAt?.toISOString() ?? null },
      targetSets: re.targetSets,
      repMin: re.repMin,
      repMax: re.repMax,
      incrementKg: re.incrementKg.toNumber(),
      restSeconds: re.restSeconds,
      notes: re.notes,
    })),
  };
}

const notFound = () => AppError.notFound("Routine not found");

/** Every routine query is scoped to its owner: another user's routine is simply "not found". */
async function findOwnRoutine(userId: string, id: string) {
  const routine = await prisma.routine.findFirst({
    where: { id, userId },
    include: routineInclude,
  });
  if (!routine) throw notFound();
  return routine;
}

/**
 * Every exercise in the list must be visible to the user (shared or their own).
 * Archived exercises can stay in a routine that already has them, but not be added.
 */
async function assertUsableExercises(
  userId: string,
  items: RoutineExerciseInput[],
  alreadyInRoutine: Set<string> = new Set(),
) {
  if (items.length === 0) return;
  const ids = [...new Set(items.map((i) => i.exerciseId))];
  const found = await prisma.exercise.findMany({
    where: { id: { in: ids }, ...visibleTo(userId) },
    select: { id: true, archivedAt: true },
  });
  const byId = new Map(found.map((e) => [e.id, e]));

  const errors: FieldError[] = [];
  items.forEach((item, i) => {
    const exercise = byId.get(item.exerciseId);
    const field = `body.exercises.${i}.exerciseId`;
    if (!exercise) errors.push({ field, message: "Exercise not found" });
    else if (exercise.archivedAt && !alreadyInRoutine.has(exercise.id)) {
      errors.push({ field, message: "This exercise is archived" });
    }
  });
  if (errors.length) throw new AppError(422, "Validation failed", errors);
}

/** Array order becomes position 0, 1, 2… Fields picked explicitly. */
function exerciseRows(items: RoutineExerciseInput[]) {
  return items.map((item, position) => ({
    exerciseId: item.exerciseId,
    position,
    targetSets: item.targetSets,
    repMin: item.repMin,
    repMax: item.repMax,
    incrementKg: item.incrementKg,
    restSeconds: item.restSeconds,
    notes: item.notes ?? null,
  }));
}

/** Copy rows from an existing routine (duplicate / copy template). */
function copiedRows(source: RoutineWithExercises) {
  return source.exercises.map((re) => ({
    exerciseId: re.exerciseId,
    position: re.position,
    targetSets: re.targetSets,
    repMin: re.repMin,
    repMax: re.repMax,
    incrementKg: re.incrementKg,
    restSeconds: re.restSeconds,
    notes: re.notes,
  }));
}

/** New routines go to the end of the user's list. */
async function nextPosition(userId: string) {
  const { _max } = await prisma.routine.aggregate({ where: { userId }, _max: { position: true } });
  return (_max.position ?? -1) + 1;
}

// ─── User routines ──────────────────────────────────────────────────────────

export async function listRoutines(userId: string, query: RoutineListQuery) {
  const where: Prisma.RoutineWhereInput = {
    userId,
    ...(query.includeArchived ? {} : { archivedAt: null }),
  };
  const [items, total] = await prisma.$transaction([
    prisma.routine.findMany({
      where,
      include: routineInclude,
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      ...toSkipTake(query),
    }),
    prisma.routine.count({ where }),
  ]);
  return { items: items.map(toRoutineDto), meta: buildPaginationMeta(query, total) };
}

export async function getRoutine(userId: string, id: string) {
  return toRoutineDto(await findOwnRoutine(userId, id));
}

export async function createRoutine(userId: string, input: RoutineCreateInput) {
  await assertUsableExercises(userId, input.exercises);
  const routine = await prisma.routine.create({
    data: {
      userId,
      name: input.name,
      notes: input.notes ?? null,
      position: await nextPosition(userId),
      exercises: { create: exerciseRows(input.exercises) },
    },
    include: routineInclude,
  });
  return toRoutineDto(routine);
}

export async function updateRoutine(userId: string, id: string, input: RoutineUpdateInput) {
  await findOwnRoutine(userId, id);
  const routine = await prisma.routine.update({
    where: { id },
    data: { name: input.name, notes: input.notes, position: input.position },
    include: routineInclude,
  });
  return toRoutineDto(routine);
}

/** Replace the whole ordered exercise list in one transaction (also how reordering works). */
export async function replaceRoutineExercises(
  userId: string,
  id: string,
  items: RoutineExerciseInput[],
) {
  const current = await findOwnRoutine(userId, id);
  await assertUsableExercises(userId, items, new Set(current.exercises.map((e) => e.exerciseId)));

  const routine = await prisma.$transaction(async (tx) => {
    await tx.routineExercise.deleteMany({ where: { routineId: id } });
    await tx.routineExercise.createMany({
      data: exerciseRows(items).map((row) => ({ ...row, routineId: id })),
    });
    return tx.routine.update({
      where: { id },
      data: { updatedAt: new Date() },
      include: routineInclude,
    });
  });
  return toRoutineDto(routine);
}

export async function duplicateRoutine(userId: string, id: string) {
  const source = await findOwnRoutine(userId, id);
  const routine = await prisma.routine.create({
    data: {
      userId,
      name: `${source.name} (copy)`.slice(0, 100),
      notes: source.notes,
      position: await nextPosition(userId),
      exercises: { create: copiedRows(source) },
    },
    include: routineInclude,
  });
  return toRoutineDto(routine);
}

/** Routines are archived, never deleted: past workouts keep pointing at them. */
export async function setRoutineArchived(userId: string, id: string, archived: boolean) {
  const current = await findOwnRoutine(userId, id);
  if (Boolean(current.archivedAt) === archived) return toRoutineDto(current);
  const routine = await prisma.routine.update({
    where: { id },
    data: { archivedAt: archived ? new Date() : null },
    include: routineInclude,
  });
  return toRoutineDto(routine);
}

// ─── Starter templates ──────────────────────────────────────────────────────

const templateWhere = { isTemplate: true, userId: null, archivedAt: null } as const;

export async function listTemplates(query: PaginationQuery) {
  const [items, total] = await prisma.$transaction([
    prisma.routine.findMany({
      where: templateWhere,
      include: routineInclude,
      orderBy: [{ position: "asc" }, { name: "asc" }],
      ...toSkipTake(query),
    }),
    prisma.routine.count({ where: templateWhere }),
  ]);
  return { items: items.map(toRoutineDto), meta: buildPaginationMeta(query, total) };
}

/** Copy a starter template into the user's own routines (then they can edit it freely). */
export async function copyTemplate(userId: string, templateId: string) {
  const template = await prisma.routine.findFirst({
    where: { id: templateId, ...templateWhere },
    include: routineInclude,
  });
  if (!template) throw AppError.notFound("Template not found");

  const routine = await prisma.routine.create({
    data: {
      userId,
      name: template.name,
      notes: template.notes,
      position: await nextPosition(userId),
      exercises: { create: copiedRows(template) },
    },
    include: routineInclude,
  });
  return toRoutineDto(routine);
}
