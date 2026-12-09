import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import { env, isProduction } from "./config/env.js";
import { logger as defaultLogger } from "./lib/logger.js";
import { createGlobalErrorHandler } from "./middleware/globalErrorHandler.js";
import { notFound } from "./middleware/notFound.js";
import { createRequestLogger } from "./middleware/requestLogger.js";
import { apiV1Router } from "./routes/index.js";

interface AppOptions {
  logger?: Logger;
}

export function createApp({ logger = defaultLogger }: AppOptions = {}) {
  const app = express();

  app.disable("x-powered-by");
  app.use(createRequestLogger(logger));
  app.use(helmet());
  // Strict CORS: only the exact FRONTEND_URL origin gets CORS headers; any other
  // origin gets none, so the browser blocks it. (Same-origin calls via the Next.js
  // /api rewrite do not need CORS at all.)
  app.use(
    cors({
      origin: (origin, callback) => callback(null, origin === env.FRONTEND_URL),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  app.use("/api/v1", apiV1Router);

  app.use(notFound);
  app.use(createGlobalErrorHandler({ isProduction }));

  return app;
}
