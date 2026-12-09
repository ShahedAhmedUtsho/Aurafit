import {
  idParamSchema,
  setCreateSchema,
  setParamsSchema,
  setUpdateSchema,
  workoutExerciseAddSchema,
  workoutExerciseParamsSchema,
  workoutExercisesReorderSchema,
  workoutExerciseUpdateSchema,
  workoutListQuerySchema,
  workoutStartSchema,
  workoutUpdateSchema,
} from "@aurafit/shared";
import { Router } from "express";
import * as c from "../controllers/workout.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const workoutsRouter = Router();
workoutsRouter.use(requireAuth);

// Fixed paths first, so "active" and "start" are not taken for a workout id.
workoutsRouter.post("/start", validate({ body: workoutStartSchema }), c.startWorkout);
workoutsRouter.get("/active", c.getActiveWorkout);

workoutsRouter.get("/", validate({ query: workoutListQuerySchema }), c.listWorkouts);
workoutsRouter.get("/:id", validate({ params: idParamSchema }), c.getWorkout);
workoutsRouter.patch(
  "/:id",
  validate({ params: idParamSchema, body: workoutUpdateSchema }),
  c.updateWorkout,
);
workoutsRouter.delete("/:id", validate({ params: idParamSchema }), c.deleteWorkout);
workoutsRouter.post("/:id/finish", validate({ params: idParamSchema }), c.finishWorkout);
workoutsRouter.post("/:id/discard", validate({ params: idParamSchema }), c.discardWorkout);

// Exercises in a workout
workoutsRouter.post(
  "/:id/exercises",
  validate({ params: idParamSchema, body: workoutExerciseAddSchema }),
  c.addExercise,
);
workoutsRouter.put(
  "/:id/exercises/order",
  validate({ params: idParamSchema, body: workoutExercisesReorderSchema }),
  c.reorderExercises,
);
workoutsRouter.patch(
  "/:id/exercises/:workoutExerciseId",
  validate({ params: workoutExerciseParamsSchema, body: workoutExerciseUpdateSchema }),
  c.updateExercise,
);
workoutsRouter.delete(
  "/:id/exercises/:workoutExerciseId",
  validate({ params: workoutExerciseParamsSchema }),
  c.removeExercise,
);

// Sets (each one is saved the moment it is logged)
workoutsRouter.post(
  "/:id/exercises/:workoutExerciseId/sets",
  validate({ params: workoutExerciseParamsSchema, body: setCreateSchema }),
  c.addSet,
);
workoutsRouter.patch(
  "/:id/exercises/:workoutExerciseId/sets/:setId",
  validate({ params: setParamsSchema, body: setUpdateSchema }),
  c.updateSet,
);
workoutsRouter.delete(
  "/:id/exercises/:workoutExerciseId/sets/:setId",
  validate({ params: setParamsSchema }),
  c.deleteSet,
);
