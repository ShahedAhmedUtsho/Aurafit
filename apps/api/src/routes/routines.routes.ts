import {
  idParamSchema,
  paginationQuerySchema,
  routineCreateSchema,
  routineExercisesReplaceSchema,
  routineListQuerySchema,
  routineUpdateSchema,
} from "@aurafit/shared";
import { Router } from "express";
import * as c from "../controllers/routine.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const routinesRouter = Router();
routinesRouter.use(requireAuth);

// Templates first, so "/templates" is not taken for a routine id.
routinesRouter.get("/templates", validate({ query: paginationQuerySchema }), c.listTemplates);
routinesRouter.post("/templates/:id/copy", validate({ params: idParamSchema }), c.copyTemplate);

routinesRouter.get("/", validate({ query: routineListQuerySchema }), c.listRoutines);
routinesRouter.post("/", validate({ body: routineCreateSchema }), c.createRoutine);
routinesRouter.get("/:id", validate({ params: idParamSchema }), c.getRoutine);
routinesRouter.patch(
  "/:id",
  validate({ params: idParamSchema, body: routineUpdateSchema }),
  c.updateRoutine,
);
routinesRouter.put(
  "/:id/exercises",
  validate({ params: idParamSchema, body: routineExercisesReplaceSchema }),
  c.replaceRoutineExercises,
);
routinesRouter.post("/:id/duplicate", validate({ params: idParamSchema }), c.duplicateRoutine);
// "Delete" archives: past workouts keep their link to the routine.
routinesRouter.delete("/:id", validate({ params: idParamSchema }), c.archiveRoutine);
routinesRouter.post("/:id/restore", validate({ params: idParamSchema }), c.restoreRoutine);
