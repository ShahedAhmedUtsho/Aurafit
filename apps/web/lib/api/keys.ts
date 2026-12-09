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
  stats: ["stats"] as const,
  bodyWeight: ["body-weight"] as const,
};
