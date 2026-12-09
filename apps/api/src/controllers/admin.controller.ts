import type {
  AdminExerciseListQuery,
  AdminOverviewQuery,
  AdminUserListQuery,
  BodyWeightListQuery,
  BodyWeightTrendQuery,
  CalendarQuery,
  ExerciseStatsQuery,
  IdParam,
  MuscleVolumeQuery,
  RoutineListQuery,
  StatsRangeQuery,
  TrainedExercisesQuery,
  WorkoutListQuery,
} from "@aurafit/shared";
import type { Request, RequestHandler } from "express";
import { getAuthUser } from "../middleware/auth.js";
import * as admin from "../services/admin.service.js";
import * as bodyWeight from "../services/bodyWeight.service.js";
import { listSharedExercises } from "../services/exercise.service.js";
import * as routines from "../services/routine.service.js";
import * as stats from "../services/stats.service.js";
import * as workouts from "../services/workout.service.js";
import { sendSuccess } from "../utils/response.js";

const requestMeta = (req: Request) => ({
  ip: req.ip ?? null,
  userAgent: req.get("user-agent") ?? null,
});

export const getOverview: RequestHandler = async (req, res) => {
  const query = req.query as unknown as AdminOverviewQuery;
  sendSuccess(res, { data: await admin.getOverview(query) });
};

export const listUsers: RequestHandler = async (req, res) => {
  const { items, meta } = await admin.listUsers(req.query as unknown as AdminUserListQuery);
  sendSuccess(res, { data: items, meta });
};

export const getUser: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const data = await admin.getUserDetail(getAuthUser(req).id, id, requestMeta(req));
  sendSuccess(res, { data });
};

export const suspendUser: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const data = await admin.setUserSuspended(getAuthUser(req).id, id, true, requestMeta(req));
  sendSuccess(res, { data, message: "Account suspended" });
};

export const unsuspendUser: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const data = await admin.setUserSuspended(getAuthUser(req).id, id, false, requestMeta(req));
  sendSuccess(res, { data, message: "Account reactivated" });
};

export const listExercises: RequestHandler = async (req, res) => {
  const { items, meta } = await listSharedExercises(req.query as unknown as AdminExerciseListQuery);
  sendSuccess(res, { data: items, meta });
};

// ─── Read-only views of one user's data ──────────────────────────────────────
// The same services the user's own screens use, called with the viewed user's
// id (from the URL, after requireViewedUser checked it exists). Nothing here writes.

/** Route middleware: 404 for an unknown user before any view handler runs. */
export const requireViewedUser: RequestHandler = async (req, _res, next) => {
  await admin.assertUserExists((req.params as IdParam).id);
  next();
};

const viewedId = (req: Request) => (req.params as IdParam).id;

export const viewOverview: RequestHandler = async (req, res) => {
  const query = req.query as unknown as StatsRangeQuery;
  sendSuccess(res, { data: await stats.getOverview(viewedId(req), query) });
};

export const viewMuscleVolume: RequestHandler = async (req, res) => {
  const { weekStart } = req.query as unknown as MuscleVolumeQuery;
  sendSuccess(res, { data: await stats.getMuscleVolume(viewedId(req), weekStart) });
};

export const viewTrainedExercises: RequestHandler = async (req, res) => {
  const query = req.query as unknown as TrainedExercisesQuery;
  const { items, meta } = await stats.listTrainedExercises(viewedId(req), query);
  sendSuccess(res, { data: items, meta });
};

export const viewExerciseStats: RequestHandler = async (req, res) => {
  const { exerciseId } = req.params as { exerciseId: string };
  const query = req.query as unknown as ExerciseStatsQuery;
  sendSuccess(res, { data: await stats.getExerciseStats(viewedId(req), exerciseId, query) });
};

export const viewCalendar: RequestHandler = async (req, res) => {
  const { month } = req.query as unknown as CalendarQuery;
  sendSuccess(res, { data: await stats.getCalendar(viewedId(req), month) });
};

export const viewWorkouts: RequestHandler = async (req, res) => {
  const query = req.query as unknown as WorkoutListQuery;
  const { items, meta } = await workouts.listWorkouts(viewedId(req), query);
  sendSuccess(res, { data: items, meta });
};

export const viewWorkout: RequestHandler = async (req, res) => {
  const { workoutId } = req.params as { workoutId: string };
  sendSuccess(res, { data: await workouts.getWorkout(viewedId(req), workoutId) });
};

export const viewRoutines: RequestHandler = async (req, res) => {
  const query = req.query as unknown as RoutineListQuery;
  const { items, meta } = await routines.listRoutines(viewedId(req), query);
  sendSuccess(res, { data: items, meta });
};

export const viewBodyWeight: RequestHandler = async (req, res) => {
  const query = req.query as unknown as BodyWeightListQuery;
  const { items, meta } = await bodyWeight.listBodyWeight(viewedId(req), query);
  sendSuccess(res, { data: items, meta });
};

export const viewBodyWeightTrend: RequestHandler = async (req, res) => {
  const query = req.query as unknown as BodyWeightTrendQuery;
  sendSuccess(res, { data: await bodyWeight.getBodyWeightTrend(viewedId(req), query) });
};
