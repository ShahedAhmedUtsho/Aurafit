import { deleteAccountSchema } from "@aurafit/shared";
import { Router } from "express";
import { deleteMeHandler, getMeHandler } from "../controllers/me.controller.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";

export const meRouter = Router();

meRouter.use(requireAuth);
meRouter.get("/", getMeHandler);
meRouter.delete("/", validate({ body: deleteAccountSchema }), deleteMeHandler);
