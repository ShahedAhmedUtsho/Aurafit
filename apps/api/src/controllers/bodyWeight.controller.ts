import type {
  BodyWeightCreateInput,
  BodyWeightListQuery,
  BodyWeightTrendQuery,
  BodyWeightUpdateInput,
  IdParam,
} from "@aurafit/shared";
import type { RequestHandler } from "express";
import { getAuthUser } from "../middleware/auth.js";
import * as bodyWeight from "../services/bodyWeight.service.js";
import { sendCreated, sendSuccess } from "../utils/response.js";

// Bodies, queries and params below were already parsed by validate() in the routes.

export const listEntries: RequestHandler = async (req, res) => {
  const query = req.query as unknown as BodyWeightListQuery;
  const { items, meta } = await bodyWeight.listBodyWeight(getAuthUser(req).id, query);
  sendSuccess(res, { data: items, meta });
};

export const getTrend: RequestHandler = async (req, res) => {
  const query = req.query as unknown as BodyWeightTrendQuery;
  sendSuccess(res, { data: await bodyWeight.getBodyWeightTrend(getAuthUser(req).id, query) });
};

export const getEntry: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  sendSuccess(res, { data: await bodyWeight.getBodyWeight(getAuthUser(req).id, id) });
};

export const createEntry: RequestHandler = async (req, res) => {
  const input = req.body as BodyWeightCreateInput;
  sendCreated(res, await bodyWeight.createBodyWeight(getAuthUser(req).id, input));
};

export const updateEntry: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  const input = req.body as BodyWeightUpdateInput;
  sendSuccess(res, { data: await bodyWeight.updateBodyWeight(getAuthUser(req).id, id, input) });
};

export const deleteEntry: RequestHandler = async (req, res) => {
  const { id } = req.params as IdParam;
  await bodyWeight.deleteBodyWeight(getAuthUser(req).id, id);
  sendSuccess(res, { message: "Entry deleted" });
};
