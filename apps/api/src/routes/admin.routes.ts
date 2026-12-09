import { exerciseCreateSchema, exerciseUpdateSchema, idParamSchema } from "@aurafit/shared";
import { Router } from "express";
import * as c from "../controllers/exercise.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

/** Admin only. The role is read from the database on every request (requireAuth). */
export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

// Shared exercise library.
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
