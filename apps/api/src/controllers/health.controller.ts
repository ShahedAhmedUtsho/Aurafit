import type { HealthResponse } from "@aurafit/shared";
import type { RequestHandler } from "express";
import { checkDatabase } from "../services/health.service.js";

export const getHealth: RequestHandler = async (_req, res) => {
  const database = await checkDatabase();
  const body: HealthResponse =
    database === "up"
      ? { success: true, message: "AuraFit API is healthy", data: { database } }
      : {
          success: false,
          message: "AuraFit API is unhealthy: database unreachable",
          data: { database },
        };
  res.status(database === "up" ? 200 : 503).json(body);
};
