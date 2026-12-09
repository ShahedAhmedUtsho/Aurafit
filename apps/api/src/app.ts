import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import { env, isProduction } from "./config/env.js";
import { auth, AUTH_BASE_PATH, CLIENT_IP_HEADER } from "./lib/auth.js";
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
  // Trust X-Forwarded-For only from known proxies (the Next.js rewrite, the host's load balancer).
  app.set("trust proxy", env.TRUST_PROXY);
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
  // The client IP for Better Auth (rate limits, security log). Always overwritten,
  // so a client-sent x-client-ip header is ignored.
  app.use((req, _res, next) => {
    req.headers[CLIENT_IP_HEADER] = req.ip ?? "";
    next();
  });

  // Better Auth must run before express.json(): it reads the raw request body itself.
  app.all(`${AUTH_BASE_PATH}/*splat`, toNodeHandler(auth));

  app.use(express.json({ limit: "100kb" }));

  app.use("/api/v1", apiV1Router);

  app.use(notFound);
  app.use(createGlobalErrorHandler({ isProduction }));

  return app;
}
