import {
  adminExerciseListQuerySchema,
  adminOverviewQuerySchema,
  adminUserExerciseParamsSchema,
  adminUserListQuerySchema,
  adminUserParamsSchema,
  adminUserWorkoutParamsSchema,
  bodyWeightListQuerySchema,
  bodyWeightTrendQuerySchema,
  calendarQuerySchema,
  exerciseCreateSchema,
  exerciseStatsQuerySchema,
  exerciseUpdateSchema,
  idParamSchema,
  muscleVolumeQuerySchema,
  routineListQuerySchema,
  statsRangeQuerySchema,
  trainedExercisesQuerySchema,
  workoutListQuerySchema,
} from "@aurafit/shared";
import { Router } from "express";
import * as a from "../controllers/admin.controller.js";
import * as c from "../controllers/exercise.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

/** Admin only. The role is read from the database on every request (requireAuth). */
export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

// Shared exercise library.
adminRouter.get("/exercises", validate({ query: adminExerciseListQuerySchema }), a.listExercises);
adminRouter.post("/exercises", validate({ body: exerciseCreateSchema }), c.createSharedExercise);
adminRouter.patch(
  "/exercises/:id",
  validate({ params: idParamSchema, body: exerciseUpdateSchema }),
  c.updateSharedExercise,
);
adminRouter.post(
  "/exercises/:id/archive",
  validate({ params: idParamSchema }),
  c.archiveSharedExercise,
);
adminRouter.post(
  "/exercises/:id/restore",
  validate({ params: idParamSchema }),
  c.restoreSharedExercise,
);

// Monitoring: activity across all users.
adminRouter.get("/overview", validate({ query: adminOverviewQuerySchema }), a.getOverview);

// Users.
adminRouter.get("/users", validate({ query: adminUserListQuerySchema }), a.listUsers);
adminRouter.get("/users/:id", validate({ params: idParamSchema }), a.getUser);
adminRouter.post("/users/:id/suspend", validate({ params: idParamSchema }), a.suspendUser);
adminRouter.post("/users/:id/unsuspend", validate({ params: idParamSchema }), a.unsuspendUser);

// Read-only views of one user's data (GET only; the same services as the user's own screens).
const viewed = [validate({ params: adminUserParamsSchema }), a.requireViewedUser];
const viewedWith = (
  params: typeof adminUserWorkoutParamsSchema | typeof adminUserExerciseParamsSchema,
) => [validate({ params }), a.requireViewedUser];
adminRouter.get(
  "/users/:id/stats/overview",
  ...viewed,
  validate({ query: statsRangeQuerySchema }),
  a.viewOverview,
);
adminRouter.get(
  "/users/:id/stats/muscle-volume",
  ...viewed,
  validate({ query: muscleVolumeQuerySchema }),
  a.viewMuscleVolume,
);
adminRouter.get(
  "/users/:id/stats/exercises",
  ...viewed,
  validate({ query: trainedExercisesQuerySchema }),
  a.viewTrainedExercises,
);
adminRouter.get(
  "/users/:id/stats/exercises/:exerciseId",
  ...viewedWith(adminUserExerciseParamsSchema),
  validate({ query: exerciseStatsQuerySchema }),
  a.viewExerciseStats,
);
adminRouter.get(
  "/users/:id/stats/calendar",
  ...viewed,
  validate({ query: calendarQuerySchema }),
  a.viewCalendar,
);
adminRouter.get(
  "/users/:id/workouts",
  ...viewed,
  validate({ query: workoutListQuerySchema }),
  a.viewWorkouts,
);
adminRouter.get(
  "/users/:id/workouts/:workoutId",
  ...viewedWith(adminUserWorkoutParamsSchema),
  a.viewWorkout,
);
adminRouter.get(
  "/users/:id/routines",
  ...viewed,
  validate({ query: routineListQuerySchema }),
  a.viewRoutines,
);
adminRouter.get(
  "/users/:id/body-weight",
  ...viewed,
  validate({ query: bodyWeightListQuerySchema }),
  a.viewBodyWeight,
);
adminRouter.get(
  "/users/:id/body-weight/trend",
  ...viewed,
  validate({ query: bodyWeightTrendQuerySchema }),
  a.viewBodyWeightTrend,
);
