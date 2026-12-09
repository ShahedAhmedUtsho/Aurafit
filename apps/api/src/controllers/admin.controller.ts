import type { AdminExerciseListQuery, AdminUserListQuery, IdParam } from "@aurafit/shared";
import type { Request, RequestHandler } from "express";
import { getAuthUser } from "../middleware/auth.js";
import * as admin from "../services/admin.service.js";
import { listSharedExercises } from "../services/exercise.service.js";
import { sendSuccess } from "../utils/response.js";

const requestMeta = (req: Request) => ({
  ip: req.ip ?? null,
  userAgent: req.get("user-agent") ?? null,
});

export const listUsers: RequestHandler = async (req, res) => {
  const { items, meta } = await admin.listUsers(req.query as unknown as AdminUserListQuery);
  sendSuccess(res, { data: items, meta });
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
