import { z } from "zod";
import type { UserRole, UserStatus } from "./auth.js";
import { EQUIPMENT, EXERCISE_TYPES } from "./exercises.js";
import { paginationQuerySchema } from "./pagination.js";

export const ADMIN_USER_STATUS_FILTERS = ["all", "ACTIVE", "SUSPENDED"] as const;

/** GET /admin/users: search matches name or email. */
export const adminUserListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(ADMIN_USER_STATUS_FILTERS).default("all"),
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
  workoutCount: number;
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
