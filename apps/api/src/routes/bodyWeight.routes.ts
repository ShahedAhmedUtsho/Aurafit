import {
  bodyWeightCreateSchema,
  bodyWeightListQuerySchema,
  bodyWeightTrendQuerySchema,
  bodyWeightUpdateSchema,
  idParamSchema,
} from "@aurafit/shared";
import { Router } from "express";
import * as c from "../controllers/bodyWeight.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const bodyWeightRouter = Router();
bodyWeightRouter.use(requireAuth);

// "/trend" first, so it is not taken for an entry id.
bodyWeightRouter.get("/trend", validate({ query: bodyWeightTrendQuerySchema }), c.getTrend);
bodyWeightRouter.get("/", validate({ query: bodyWeightListQuerySchema }), c.listEntries);
bodyWeightRouter.post("/", validate({ body: bodyWeightCreateSchema }), c.createEntry);
bodyWeightRouter.get("/:id", validate({ params: idParamSchema }), c.getEntry);
bodyWeightRouter.patch(
  "/:id",
  validate({ params: idParamSchema, body: bodyWeightUpdateSchema }),
  c.updateEntry,
);
bodyWeightRouter.delete("/:id", validate({ params: idParamSchema }), c.deleteEntry);
