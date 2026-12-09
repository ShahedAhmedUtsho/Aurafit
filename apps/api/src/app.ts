import express from "express";
import type { HealthResponse } from "@aurafit/shared";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/v1/health", (_req, res) => {
    const body: HealthResponse = { success: true, message: "AuraFit API is healthy" };
    res.status(200).json(body);
  });

  return app;
}
