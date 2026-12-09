import {
  exerciseCreateSchema,
  exerciseListQuerySchema,
  exerciseUpdateSchema,
  idParamSchema,
} from "@aurafit/shared";
import { Router } from "express";
import * as c from "../controllers/exercise.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const exercisesRouter = Router();
exercisesRouter.use(requireAuth);

exercisesRouter.get("/", validate({ query: exerciseListQuerySchema }), c.listExercises);
exercisesRouter.post("/", validate({ body: exerciseCreateSchema }), c.createCustomExercise);
exercisesRouter.get("/:id", validate({ params: idParamSchema }), c.getExercise);
exercisesRouter.patch(
  "/:id",
  validate({ params: idParamSchema, body: exerciseUpdateSchema }),
  c.updateCustomExercise,
);
exercisesRouter.delete("/:id", validate({ params: idParamSchema }), c.deleteCustomExercise);

export const muscleGroupsRouter = Router();
muscleGroupsRouter.use(requireAuth);
muscleGroupsRouter.get("/", c.listMuscleGroups);
