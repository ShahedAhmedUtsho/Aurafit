import type { RequestHandler } from "express";
import { AppError } from "../utils/AppError.js";

/** Any request that no route handled. */
export const notFound: RequestHandler = (_req, _res, next) => {
  next(AppError.notFound("Route not found"));
};
