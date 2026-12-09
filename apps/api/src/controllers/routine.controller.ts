import type {
  IdParam,
  PaginationQuery,
  RoutineCreateInput,
  RoutineExercisesReplaceInput,
  RoutineListQuery,
  RoutineUpdateInput,
} from "@aurafit/shared";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/auth.js";
import * as routines from "../services/routine.service.js";
import { sendCreated, sendSuccess } from "../utils/response.js";

// Bodies, queries and params below were already parsed by validate() in the routes.

export const listRoutines: RequestHandler = async (req, res) => {
  const query = req.query as unknown as RoutineListQuery;
  const { items, meta } = await routines.listRoutines(getAuthUser(req).id, query);
  sendSuccess(res, { data: items, meta });
};

export const getRoutine: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, { data: await routines.getRoutine(getAuthUser(req).id, id) });
};

export const createRoutine: RequestHandler = async (req, res) => {
  sendCreated(
    res,
    await routines.createRoutine(getAuthUser(req).id, req.body as RoutineCreateInput),
  );
};

export const updateRoutine: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const input = req.body as RoutineUpdateInput;
  sendSuccess(res, { data: await routines.updateRoutine(getAuthUser(req).id, id, input) });
};

export const replaceRoutineExercises: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const { exercises } = req.body as RoutineExercisesReplaceInput;
  sendSuccess(res, {
    data: await routines.replaceRoutineExercises(getAuthUser(req).id, id, exercises),
  });
};

export const duplicateRoutine: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendCreated(res, await routines.duplicateRoutine(getAuthUser(req).id, id));
};

export const archiveRoutine: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, {
    data: await routines.setRoutineArchived(getAuthUser(req).id, id, true),
    message: "Routine archived",
  });
};

export const restoreRoutine: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, { data: await routines.setRoutineArchived(getAuthUser(req).id, id, false) });
};

export const listTemplates: RequestHandler = async (req, res) => {
  const { items, meta } = await routines.listTemplates(req.query as unknown as PaginationQuery);
  sendSuccess(res, { data: items, meta });
};

export const copyTemplate: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendCreated(res, await routines.copyTemplate(getAuthUser(req).id, id));
};
