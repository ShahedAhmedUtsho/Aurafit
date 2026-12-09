import type {
  CalendarQuery,
  ExerciseStatsQuery,
  IdParam,
  MuscleVolumeQuery,
  StatsRangeQuery,
  TrainedExercisesQuery,
} from "@aurafit/shared";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/auth.js";
import * as stats from "../services/stats.service.js";
import { sendSuccess } from "../utils/response.js";

// Queries and params below were already parsed by validate() in the routes.

export const getOverview: RequestHandler = async (req, res) => {
  const query = req.query as unknown as StatsRangeQuery;
  sendSuccess(res, { data: await stats.getOverview(getAuthUser(req).id, query) });
};

export const getMuscleVolume: RequestHandler = async (req, res) => {
  const { weekStart } = req.query as unknown as MuscleVolumeQuery;
  sendSuccess(res, { data: await stats.getMuscleVolume(getAuthUser(req).id, weekStart) });
};

export const getExerciseStats: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const query = req.query as unknown as ExerciseStatsQuery;
  sendSuccess(res, { data: await stats.getExerciseStats(getAuthUser(req).id, id, query) });
};

export const getCalendar: RequestHandler = async (req, res) => {
  const { month } = req.query as unknown as CalendarQuery;
  sendSuccess(res, { data: await stats.getCalendar(getAuthUser(req).id, month) });
};

export const listTrainedExercises: RequestHandler = async (req, res) => {
  const query = req.query as unknown as TrainedExercisesQuery;
  const { items, meta } = await stats.listTrainedExercises(getAuthUser(req).id, query);
  sendSuccess(res, { data: items, meta });
};
