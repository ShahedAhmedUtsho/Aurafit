import {
  ACTIVITY_SEGMENTS,
  type ActivitySegment,
  type AdminOverviewDto,
  type AdminOverviewQuery,
  type AdminTopUserDto,
  type AdminUserDetailDto,
  type AdminUserDto,
  type AdminUserListQuery,
  type UserRole,
  type UserStatus,
} from "@aurafit/shared";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../utils/AppError.js";
import { buildPaginationMeta, toSkipTake } from "../utils/pagination.js";
import { round2 } from "./progression.service.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Timestamps are stored as UTC without a zone, so "now" is compared in UTC too. */
const NOW = Prisma.sql`(now() AT TIME ZONE 'UTC')`;

/**
 * Per-user activity from finished workouts. `weeks4` counts UTC weeks with a
 * workout among this week and the 3 before it. `filter` limits it to some users.
 */
function activityCte(filter: Prisma.Sql = Prisma.empty) {
  return Prisma.sql`
    activity AS (
      SELECT u.id AS "userId",
             count(w.id)::int AS total,
             (count(w.id) FILTER (WHERE w."startedAt" >= ${NOW} - interval '30 days'))::int AS last30,
             (count(DISTINCT date_trunc('week', w."startedAt"))
                FILTER (WHERE w."startedAt" >= date_trunc('week', ${NOW}) - interval '3 weeks'))::int AS weeks4,
             max(w."startedAt") AS "lastWorkoutAt",
             min(w."startedAt") AS "firstWorkoutAt"
        FROM "User" u
        LEFT JOIN "Workout" w ON w."userId" = u.id AND w.status = 'COMPLETED'
        ${filter}
       GROUP BY u.id
    )`;
}

/** The segment rules documented on ACTIVITY_SEGMENTS (packages/shared). */
const SEGMENT = Prisma.sql`
  CASE
    WHEN a.total = 0 THEN 'NEVER'
    WHEN a.weeks4 >= 3 THEN 'REGULAR'
    WHEN a."lastWorkoutAt" >= ${NOW} - interval '14 days' THEN 'ACTIVE'
    ELSE 'LAPSED'
  END`;

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  createdAt: Date;
  total: number;
  last30: number;
  weeks4: number;
  lastWorkoutAt: Date | null;
  firstWorkoutAt: Date | null;
  lastLoginAt: Date | null;
  segment: ActivitySegment;
}

const ORDER_BY: Record<AdminUserListQuery["sort"], Prisma.Sql> = {
  newest: Prisma.sql`"createdAt" DESC, id ASC`,
  "last-active": Prisma.sql`"lastWorkoutAt" DESC NULLS LAST, "createdAt" DESC, id ASC`,
  "most-active": Prisma.sql`last30 DESC, total DESC, "lastWorkoutAt" DESC NULLS LAST, id ASC`,
};

/** Users with their activity, as one SQL query (no query per user). */
function usersSql(where: Prisma.Sql, activityFilter: Prisma.Sql = Prisma.empty) {
  return Prisma.sql`
    WITH ${activityCte(activityFilter)},
    listed AS (
      SELECT u.id, u.name, u.email, u.role::text AS role, u.status::text AS status,
             u."emailVerified", u."createdAt",
             a.total, a.last30, a.weeks4, a."lastWorkoutAt", a."firstWorkoutAt",
             (SELECT max(se."createdAt") FROM "SecurityEvent" se
               WHERE se."userId" = u.id AND se.type = 'LOGIN') AS "lastLoginAt",
             ${SEGMENT} AS segment
        FROM "User" u
        JOIN activity a ON a."userId" = u.id
    )
    SELECT * FROM listed WHERE ${where}`;
}

function toAdminUserDto(u: AdminUserRow): AdminUserDto {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    emailVerified: u.emailVerified,
    createdAt: u.createdAt.toISOString(),
    workoutCount: u.total,
    workoutsLast30Days: u.last30,
    lastWorkoutAt: u.lastWorkoutAt?.toISOString() ?? null,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
    segment: u.segment,
  };
}

async function findAdminUser(id: string): Promise<AdminUserRow | null> {
  const [row] = await prisma.$queryRaw<AdminUserRow[]>(
    usersSql(Prisma.sql`id = ${id}`, Prisma.sql`WHERE u.id = ${id}`),
  );
  return row ?? null;
}

export async function listUsers(query: AdminUserListQuery) {
  const search = query.search ? `%${query.search.replace(/[\\%_]/g, "\\$&")}%` : null;
  const conditions = [
    query.status === "all" ? null : Prisma.sql`status = ${query.status}`,
    query.segment ? Prisma.sql`segment = ${query.segment}` : null,
    search ? Prisma.sql`(name ILIKE ${search} OR email ILIKE ${search})` : null,
  ].filter((c): c is Prisma.Sql => c !== null);
  const where = conditions.length > 0 ? Prisma.join(conditions, " AND ") : Prisma.sql`TRUE`;
  const { skip, take } = toSkipTake(query);

  const [rows, [count]] = await Promise.all([
    prisma.$queryRaw<AdminUserRow[]>`
      ${usersSql(where)} ORDER BY ${ORDER_BY[query.sort]} LIMIT ${take} OFFSET ${skip}`,
    prisma.$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total FROM (${usersSql(where)}) counted`,
  ]);
  return { items: rows.map(toAdminUserDto), meta: buildPaginationMeta(query, count?.total ?? 0) };
}

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

/**
 * Suspend or reactivate a user. One transaction: the status change, the security
 * log row (with the admin as actor) and, on suspend, removing every session, so
 * they are logged out at once. Admins can't change themselves or another admin.
 * Repeating a call changes nothing.
 */
export async function setUserSuspended(
  adminId: string,
  userId: string,
  suspended: boolean,
  meta: RequestMeta,
): Promise<AdminUserDto> {
  if (userId === adminId) throw AppError.badRequest("You can't suspend your own account");

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { role: true, status: true },
    });
    if (!user) throw AppError.notFound("User not found");
    if (user.role === "ADMIN") throw AppError.forbidden("Admin accounts can't be suspended here");

    const status = suspended ? "SUSPENDED" : "ACTIVE";
    if (user.status === status) return;

    await tx.user.update({ where: { id: userId }, data: { status } });
    if (suspended) await tx.session.deleteMany({ where: { userId } });
    await tx.securityEvent.create({
      data: {
        type: suspended ? "ACCOUNT_SUSPENDED" : "ACCOUNT_UNSUSPENDED",
        userId,
        actorId: adminId,
        ip: meta.ip || null,
        userAgent: meta.userAgent ? meta.userAgent.slice(0, 500) : null,
      },
    });
  });
  const row = await findAdminUser(userId);
  if (!row) throw AppError.notFound("User not found");
  return toAdminUserDto(row);
}

// ─── Monitoring ──────────────────────────────────────────────────────────────

const RANGE_DAYS: Record<AdminOverviewQuery["range"], number> = { "7d": 7, "30d": 30, "90d": 90 };

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

/** Totals, daily activity, segments and the most active users, over UTC days. */
export async function getOverview(query: AdminOverviewQuery): Promise<AdminOverviewDto> {
  const days = RANGE_DAYS[query.range];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const from = new Date(today.getTime() - (days - 1) * DAY_MS);
  const inRange = Prisma.sql`w.status = 'COMPLETED' AND w."startedAt" >= ${from}`;
  // Working and drop sets that were done; warm-ups are not training volume.
  const doneSets = Prisma.sql`s."completedAt" IS NOT NULL AND s."setType" <> 'WARMUP'`;

  const [[users], [workouts], [sets], segmentRows, daily, top] = await Promise.all([
    prisma.$queryRaw<{ total: number; newInRange: number; verified: number; suspended: number }[]>`
      SELECT count(*)::int AS total,
             (count(*) FILTER (WHERE "createdAt" >= ${from}))::int AS "newInRange",
             (count(*) FILTER (WHERE "emailVerified"))::int AS verified,
             (count(*) FILTER (WHERE status = 'SUSPENDED'))::int AS suspended
        FROM "User"`,
    prisma.$queryRaw<{ activeUsers: number; workouts: number }[]>`
      SELECT count(DISTINCT w."userId")::int AS "activeUsers", count(*)::int AS workouts
        FROM "Workout" w WHERE ${inRange}`,
    prisma.$queryRaw<{ sets: number; volumeKg: number }[]>`
      SELECT count(*)::int AS sets,
             coalesce(sum(s."weightKg" * s.reps), 0)::float8 AS "volumeKg"
        FROM "SetLog" s
        JOIN "WorkoutExercise" we ON we.id = s."workoutExerciseId"
        JOIN "Workout" w ON w.id = we."workoutId"
       WHERE ${inRange} AND ${doneSets}`,
    prisma.$queryRaw<{ segment: ActivitySegment; count: number }[]>`
      WITH ${activityCte()}
      SELECT ${SEGMENT} AS segment, count(*)::int AS count FROM activity a GROUP BY 1`,
    prisma.$queryRaw<{ date: Date; workouts: number; activeUsers: number; signups: number }[]>`
      SELECT d::date AS date,
             coalesce(w.workouts, 0)::int AS workouts,
             coalesce(w.active, 0)::int AS "activeUsers",
             coalesce(u.signups, 0)::int AS signups
        FROM generate_series(${isoDate(from)}::date, ${isoDate(today)}::date, interval '1 day') d
        LEFT JOIN (
          SELECT w."startedAt"::date AS day, count(*) AS workouts, count(DISTINCT w."userId") AS active
            FROM "Workout" w WHERE ${inRange} GROUP BY 1
        ) w ON w.day = d::date
        LEFT JOIN (
          SELECT "createdAt"::date AS day, count(*) AS signups
            FROM "User" WHERE "createdAt" >= ${from} GROUP BY 1
        ) u ON u.day = d::date
       ORDER BY 1`,
    prisma.$queryRaw<(Omit<AdminTopUserDto, "lastWorkoutAt"> & { lastWorkoutAt: Date | null })[]>`
      WITH ${activityCte()},
      ranged AS (
        SELECT w."userId", count(*)::int AS workouts,
               count(DISTINCT w."startedAt"::date)::int AS "activeDays"
          FROM "Workout" w WHERE ${inRange} GROUP BY 1
      ),
      ranged_sets AS (
        SELECT w."userId", count(*)::int AS sets,
               coalesce(sum(s."weightKg" * s.reps), 0)::float8 AS "volumeKg"
          FROM "SetLog" s
          JOIN "WorkoutExercise" we ON we.id = s."workoutExerciseId"
          JOIN "Workout" w ON w.id = we."workoutId"
         WHERE ${inRange} AND ${doneSets}
         GROUP BY 1
      )
      SELECT u.id, u.name, u.email, r.workouts, coalesce(rs.sets, 0)::int AS sets,
             coalesce(rs."volumeKg", 0)::float8 AS "volumeKg", r."activeDays",
             a."lastWorkoutAt", ${SEGMENT} AS segment
        FROM ranged r
        JOIN "User" u ON u.id = r."userId"
        JOIN activity a ON a."userId" = r."userId"
        LEFT JOIN ranged_sets rs ON rs."userId" = r."userId"
       ORDER BY r.workouts DESC, sets DESC, u.id ASC
       LIMIT 10`,
  ]);

  const segments = Object.fromEntries(ACTIVITY_SEGMENTS.map((s) => [s, 0])) as Record<
    ActivitySegment,
    number
  >;
  for (const row of segmentRows) segments[row.segment] = row.count;

  return {
    range: query.range,
    from: isoDate(from),
    to: isoDate(today),
    users: {
      total: users?.total ?? 0,
      newInRange: users?.newInRange ?? 0,
      verified: users?.verified ?? 0,
      suspended: users?.suspended ?? 0,
    },
    activity: {
      activeUsers: workouts?.activeUsers ?? 0,
      workouts: workouts?.workouts ?? 0,
      sets: sets?.sets ?? 0,
      volumeKg: round2(sets?.volumeKg ?? 0),
    },
    segments,
    daily: daily.map((d) => ({
      date: isoDate(d.date),
      workouts: d.workouts,
      activeUsers: d.activeUsers,
      signups: d.signups,
    })),
    topUsers: top.map((u) => ({
      ...u,
      volumeKg: round2(u.volumeKg),
      lastWorkoutAt: u.lastWorkoutAt?.toISOString() ?? null,
    })),
  };
}

/** Repeated views of the same user by the same admin within this window log once. */
const VIEW_LOG_WINDOW_MS = 10 * 60 * 1000;

/**
 * One user's profile and activity for monitoring. Every view is written to the
 * security log with the admin as actor, so access to a user's data is traceable.
 */
export async function getUserDetail(
  adminId: string,
  userId: string,
  meta: RequestMeta,
): Promise<AdminUserDetailDto> {
  const row = await findAdminUser(userId);
  if (!row) throw AppError.notFound("User not found");

  if (adminId !== userId) {
    const recent = await prisma.securityEvent.findFirst({
      where: {
        type: "ADMIN_VIEWED_USER",
        userId,
        actorId: adminId,
        createdAt: { gte: new Date(Date.now() - VIEW_LOG_WINDOW_MS) },
      },
      select: { id: true },
    });
    if (!recent) {
      await prisma.securityEvent.create({
        data: {
          type: "ADMIN_VIEWED_USER",
          userId,
          actorId: adminId,
          ip: meta.ip || null,
          userAgent: meta.userAgent ? meta.userAgent.slice(0, 500) : null,
        },
      });
    }
  }

  const [settings, routines, customExercises, personalRecords, bodyWeightEntries, events] =
    await Promise.all([
      prisma.userSettings.findUnique({
        where: { userId },
        select: { unit: true, timezone: true },
      }),
      prisma.routine.count({ where: { userId, archivedAt: null } }),
      prisma.exercise.count({ where: { ownerId: userId, archivedAt: null } }),
      prisma.personalRecord.count({ where: { userId, previousValue: { not: null } } }),
      prisma.bodyWeightEntry.count({ where: { userId } }),
      prisma.securityEvent.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 15,
        select: { type: true, createdAt: true, ip: true, actor: { select: { name: true } } },
      }),
    ]);

  return {
    user: toAdminUserDto(row),
    settings,
    counts: { routines, customExercises, personalRecords, bodyWeightEntries },
    activity: {
      firstWorkoutAt: row.firstWorkoutAt?.toISOString() ?? null,
      activeWeeksLast4: row.weeks4,
    },
    recentEvents: events.map((e) => ({
      type: e.type,
      createdAt: e.createdAt.toISOString(),
      ip: e.ip,
      actorName: e.actor?.name ?? null,
    })),
  };
}

/** For the read-only "view a user" routes: 404 unless the user exists. */
export async function assertUserExists(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) throw AppError.notFound("User not found");
}
