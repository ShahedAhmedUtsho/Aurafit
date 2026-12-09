import {
  calendarQuerySchema,
  exerciseStatsQuerySchema,
  idParamSchema,
  muscleVolumeQuerySchema,
  statsRangeQuerySchema,
  trainedExercisesQuerySchema,
} from "@aurafit/shared";
import { Router } from "express";
import * as c from "../controllers/stats.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const statsRouter = Router();
statsRouter.use(requireAuth);

statsRouter.get("/overview", validate({ query: statsRangeQuerySchema }), c.getOverview);
statsRouter.get("/muscle-volume", validate({ query: muscleVolumeQuerySchema }), c.getMuscleVolume);
statsRouter.get(
  "/exercises",
  validate({ query: trainedExercisesQuerySchema }),
  c.listTrainedExercises,
);
statsRouter.get(
  "/exercises/:id",
  validate({ params: idParamSchema, query: exerciseStatsQuerySchema }),
  c.getExerciseStats,
);
statsRouter.get("/calendar", validate({ query: calendarQuerySchema }), c.getCalendar);
