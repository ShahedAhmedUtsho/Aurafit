import type {
  ExerciseCreateInput,
  ExerciseListQuery,
  ExerciseUpdateInput,
  IdParam,
} from "@aurafit/shared";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/auth.js";
import * as exercises from "../services/exercise.service.js";
import { sendCreated, sendSuccess } from "../utils/response.js";

// Bodies, queries and params below were already parsed by validate() in the routes.

export const listMuscleGroups: RequestHandler = async (_req, res) => {
  sendSuccess(res, { data: await exercises.listMuscleGroups() });
};

export const listExercises: RequestHandler = async (req, res) => {
  const query = req.query as unknown as ExerciseListQuery;
  const { items, meta } = await exercises.listExercises(getAuthUser(req).id, query);
  sendSuccess(res, { data: items, meta });
};

export const getExercise: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, { data: await exercises.getExercise(getAuthUser(req).id, id) });
};

export const createCustomExercise: RequestHandler = async (req, res) => {
  const input = req.body as ExerciseCreateInput;
  sendCreated(res, await exercises.createCustomExercise(getAuthUser(req).id, input));
};

export const updateCustomExercise: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const input = req.body as ExerciseUpdateInput;
  sendSuccess(res, { data: await exercises.updateCustomExercise(getAuthUser(req).id, id, input) });
};

export const deleteCustomExercise: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const result = await exercises.deleteCustomExercise(getAuthUser(req).id, id);
  sendSuccess(res, {
    data: result,
    message: result.archived
      ? "Exercise archived: it is used in your workout history"
      : "Exercise deleted",
  });
};

// ─── Admin ──────────────────────────────────────────────────────────────────

export const createSharedExercise: RequestHandler = async (req, res) => {
  sendCreated(res, await exercises.createSharedExercise(req.body as ExerciseCreateInput));
};

export const updateSharedExercise: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, {
    data: await exercises.updateSharedExercise(id, req.body as ExerciseUpdateInput),
  });
};

export const archiveSharedExercise: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, { data: await exercises.setSharedExerciseArchived(id, true) });
};

export const restoreSharedExercise: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, { data: await exercises.setSharedExerciseArchived(id, false) });
};
