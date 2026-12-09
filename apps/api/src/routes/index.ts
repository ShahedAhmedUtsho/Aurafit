import { Router } from "express";
import { adminRouter } from "./admin.routes.js";
import { exercisesRouter, muscleGroupsRouter } from "./exercises.routes.js";
import { healthRouter } from "./health.routes.js";
import { meRouter } from "./me.routes.js";
import { routinesRouter } from "./routines.routes.js";
import { workoutsRouter } from "./workouts.routes.js";

/** Every route lives under /api/v1. Auth routes (/api/v1/auth/*) are mounted in app.ts. */
export const apiV1Router = Router();

apiV1Router.use("/health", healthRouter);
apiV1Router.use("/me", meRouter);
apiV1Router.use("/muscle-groups", muscleGroupsRouter);
apiV1Router.use("/exercises", exercisesRouter);
apiV1Router.use("/routines", routinesRouter);
apiV1Router.use("/workouts", workoutsRouter);
apiV1Router.use("/admin", adminRouter);
