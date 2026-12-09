import { Router } from "express";
import { healthRouter } from "./health.routes.js";

/** Every route lives under /api/v1. */
export const apiV1Router = Router();

apiV1Router.use("/health", healthRouter);
