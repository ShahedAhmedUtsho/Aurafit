import { Router } from "express";
import { healthRouter } from "./health.routes.js";
import { meRouter } from "./me.routes.js";

/** Every route lives under /api/v1. Auth routes (/api/v1/auth/*) are mounted in app.ts. */
export const apiV1Router = Router();

apiV1Router.use("/health", healthRouter);
apiV1Router.use("/me", meRouter);
