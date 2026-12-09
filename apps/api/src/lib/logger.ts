import pino, { type DestinationStream, type LoggerOptions } from "pino";
import { env } from "../config/env.js";

/** Never log credentials. Bodies are not logged at all (pino-http does not log them). */
export const REDACT_PATHS = [
  "req.headers.cookie",
  "req.headers.authorization",
  'res.headers["set-cookie"]',
  "*.password",
  "*.token",
];

interface CreateLoggerOptions {
  destination?: DestinationStream;
  level?: LoggerOptions["level"];
}

export function createLogger({ destination, level }: CreateLoggerOptions = {}) {
  const options: LoggerOptions = {
    level: level ?? env.LOG_LEVEL ?? (env.NODE_ENV === "test" ? "silent" : "info"),
    redact: { paths: REDACT_PATHS, censor: "[Redacted]" },
  };
  if (destination) return pino(options, destination);
  if (env.NODE_ENV === "development") {
    return pino({ ...options, transport: { target: "pino-pretty", options: { colorize: true } } });
  }
  return pino(options);
}

export const logger = createLogger();
