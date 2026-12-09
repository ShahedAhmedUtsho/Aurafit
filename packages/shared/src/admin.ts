import { z } from "zod";
import type { UserRole, UserStatus } from "./auth.js";
import { EQUIPMENT, EXERCISE_TYPES } from "./exercises.js";
import { paginationQuerySchema } from "./pagination.js";

export const ADMIN_USER_STATUS_FILTERS = ["all", "ACTIVE", "SUSPENDED"] as const;

/**
 * How regularly someone trains, from finished workouts (UTC weeks):
 * - REGULAR: trained in at least 3 of the last 4 weeks
 * - ACTIVE: not regular, but trained in the last 14 days
 * - LAPSED: has trained before, but not in the last 14 days
 * - NEVER: no finished workout yet
 */
export const ACTIVITY_SEGMENTS = ["REGULAR", "ACTIVE", "LAPSED", "NEVER"] as const;
export type ActivitySegment = (typeof ACTIVITY_SEGMENTS)[number];

export const ADMIN_USER_SORTS = ["newest", "last-active", "most-active"] as const;
export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];

/** GET /admin/users: search matches name or email. */
export const adminUserListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(ADMIN_USER_STATUS_FILTERS).default("all"),
  segment: z.enum(ACTIVITY_SEGMENTS).optional(),
  sort: z.enum(ADMIN_USER_SORTS).default("newest"),
});
export type AdminUserListQuery = z.infer<typeof adminUserListQuerySchema>;

export interface AdminUserDto {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  createdAt: string;
  /** Finished workouts, all time. */
  workoutCount: number;
  /** Finished workouts in the last 30 days. */
  workoutsLast30Days: number;
  lastWorkoutAt: string | null;
  lastLoginAt: string | null;
  segment: ActivitySegment;
}

/** Params of the read-only "view a user" routes. */
export const adminUserParamsSchema = z.object({ id: z.string().min(1).max(64) });
export const adminUserWorkoutParamsSchema = adminUserParamsSchema.extend({
  workoutId: z.string().min(1).max(64),
});
export const adminUserExerciseParamsSchema = adminUserParamsSchema.extend({
  exerciseId: z.string().min(1).max(64),
});

export const ADMIN_OVERVIEW_RANGES = ["7d", "30d", "90d"] as const;
export type AdminOverviewRange = (typeof ADMIN_OVERVIEW_RANGES)[number];

/** GET /admin/overview */
export const adminOverviewQuerySchema = z.object({
  range: z.enum(ADMIN_OVERVIEW_RANGES).default("30d"),
});
export type AdminOverviewQuery = z.infer<typeof adminOverviewQuerySchema>;

export interface AdminTopUserDto {
  id: string;
  name: string;
  email: string;
  workouts: number;
  /** Completed working and drop sets. */
  sets: number;
  volumeKg: number;
  /** Days with at least one finished workout. */
  activeDays: number;
  lastWorkoutAt: string | null;
  segment: ActivitySegment;
}

export interface AdminOverviewDto {
  range: AdminOverviewRange;
  /** UTC dates, inclusive. */
  from: string;
  to: string;
  users: { total: number; newInRange: number; verified: number; suspended: number };
  activity: { activeUsers: number; workouts: number; sets: number; volumeKg: number };
  /** Every user counted once, by how regularly they train now. */
  segments: Record<ActivitySegment, number>;
  /** One row per UTC day in the range, oldest first. */
  daily: { date: string; workouts: number; activeUsers: number; signups: number }[];
  /** The 10 users with the most finished workouts in the range. */
  topUsers: AdminTopUserDto[];
}

export interface AdminSecurityEventDto {
  type: string;
  createdAt: string;
  ip: string | null;
  /** The admin who did it, for admin actions. */
  actorName: string | null;
}

/** GET /admin/users/:id */
export interface AdminUserDetailDto {
  user: AdminUserDto;
  settings: { unit: string; timezone: string } | null;
  counts: {
    routines: number;
    customExercises: number;
    personalRecords: number;
    bodyWeightEntries: number;
  };
  activity: {
    firstWorkoutAt: string | null;
    /** Weeks with a finished workout among the last 4 (UTC). */
    activeWeeksLast4: number;
  };
  /** Logins, password changes, suspensions and admin views, newest first. */
  recentEvents: AdminSecurityEventDto[];
}

export const ADMIN_EXERCISE_FILTERS = ["active", "archived", "all"] as const;

/** GET /admin/exercises: the shared library, archived ones included on request. */
export const adminExerciseListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  archived: z.enum(ADMIN_EXERCISE_FILTERS).default("active"),
  equipment: z.enum(EQUIPMENT).optional(),
  type: z.enum(EXERCISE_TYPES).optional(),
});
export type AdminExerciseListQuery = z.infer<typeof adminExerciseListQuerySchema>;
