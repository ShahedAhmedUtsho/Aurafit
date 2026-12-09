import { deleteAccountSchema, exportQuerySchema, settingsUpdateSchema } from "@aurafit/shared";
import { Router } from "express";
import {
  deleteMeHandler,
  exportHandler,
  getMeHandler,
  updateSettingsHandler,
} from "../controllers/me.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const meRouter = Router();

meRouter.use(requireAuth);
meRouter.get("/", getMeHandler);
meRouter.delete("/", validate({ body: deleteAccountSchema }), deleteMeHandler);
meRouter.patch("/settings", validate({ body: settingsUpdateSchema }), updateSettingsHandler);
meRouter.get("/export", validate({ query: exportQuerySchema }), exportHandler);
