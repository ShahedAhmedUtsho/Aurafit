/** TanStack Query keys, in one place so invalidation never misses a cache entry. */
export const queryKeys = {
  me: ["me"] as const,
  exercises: (query?: unknown) => ["exercises", query ?? {}] as const,
  muscleGroups: ["muscle-groups"] as const,
  routines: (query?: unknown) => ["routines", query ?? {}] as const,
  routine: (id: string) => ["routine", id] as const,
  templates: ["templates"] as const,
  activeWorkout: ["workouts", "active"] as const,
  workouts: (query?: unknown) => ["workouts", "list", query ?? {}] as const,
  workout: (id: string) => ["workouts", "detail", id] as const,
  /** Prefix of every stats query: invalidate it when workouts change. */
  stats: ["stats"] as const,
  overview: (query?: unknown) => ["stats", "overview", query ?? {}] as const,
  muscleVolume: (weekStart?: string) => ["stats", "muscle-volume", weekStart ?? "this"] as const,
  exerciseStats: (id: string, query?: unknown) => ["stats", "exercise", id, query ?? {}] as const,
  calendar: (month?: string) => ["stats", "calendar", month ?? "this"] as const,
  /** Prefix of every body weight query. */
  bodyWeight: ["body-weight"] as const,
  bodyWeightList: (query?: unknown) => ["body-weight", "list", query ?? {}] as const,
  bodyWeightTrend: (query?: unknown) => ["body-weight", "trend", query ?? {}] as const,
  adminUsers: (query?: unknown) => ["admin", "users", query ?? {}] as const,
  adminOverview: (query?: unknown) => ["admin", "overview", query ?? {}] as const,
  adminUser: (id: string) => ["admin", "user", id] as const,
  adminUserRoutines: (id: string) => ["admin", "user", id, "routines"] as const,
  adminExercises: (query?: unknown) => ["admin", "exercises", query ?? {}] as const,
};

/**
 * A user-data key for the signed-in user, or for a user an admin is viewing.
 * Viewed users' data lives under ["admin", "view", id], apart from the admin's own.
 */
export function scopedKey<K extends readonly unknown[]>(key: K, viewAs: string | null) {
  return viewAs ? (["admin", "view", viewAs, ...key] as const) : key;
}
