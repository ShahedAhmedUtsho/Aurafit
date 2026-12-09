import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";

const SAFE_REQUEST_ID = /^[\w-]{1,64}$/;
const SENSITIVE_QUERY_KEYS = new Set(["token", "code", "password"]);

/**
 * The URL as it may be logged. Auth links carry secrets (the email verification
 * token in the query, the password reset token in the path), so those are redacted.
 */
export function safeUrl(url: string): string {
  const parsed = new URL(url, "http://log.invalid");
  const path = parsed.pathname.replace(/(\/reset-password\/)[^/]+/, "$1[Redacted]");
  for (const key of [...parsed.searchParams.keys()]) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) parsed.searchParams.set(key, "[Redacted]");
  }
  const query = parsed.searchParams.toString();
  return query ? `${path}?${query}` : path;
}

/** Reuse a well-formed incoming X-Request-Id (e.g. from a proxy), otherwise generate one. */
function requestId(req: IncomingMessage, res: ServerResponse) {
  const incoming = req.headers["x-request-id"];
  const id =
    typeof incoming === "string" && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader("X-Request-Id", id);
  return id;
}

/** HTTP request logging with a request id. Headers are redacted by the logger; bodies are never logged. */
export function createRequestLogger(logger: Logger) {
  return pinoHttp({
    logger,
    genReqId: requestId,
    customLogLevel: (_req, res, err) =>
      err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
    // Log only what helps debugging. Headers (cookies, authorization) and bodies are never logged.
    serializers: {
      req: (req: { id: string; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        url: safeUrl(req.url),
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  });
}
