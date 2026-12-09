import type { ApiResponse } from "@aurafit/shared";
import type { ErrorRequestHandler } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../utils/AppError.js";

interface ErrorHandlerOptions {
  /** In production, unexpected errors show a generic message and never a stack trace. */
  isProduction: boolean;
}

/** Prisma error codes mapped to safe client messages. */
const PRISMA_ERRORS: Record<string, AppError> = {
  P2002: AppError.conflict("A record with these details already exists"),
  P2025: AppError.notFound("Not found"),
  P2003: AppError.conflict("This action conflicts with related data"),
};

/** Errors raised by Express's own body parser carry an HTTP status and a safe `expose` flag. */
function isHttpError(err: unknown): err is { status: number; expose: boolean; message: string } {
  return (
    typeof err === "object" &&
    err !== null &&
    "status" in err &&
    typeof err.status === "number" &&
    "expose" in err &&
    err.expose === true
  );
}

function toAppError(err: unknown): AppError | null {
  if (err instanceof AppError) return err;
  if (err instanceof Prisma.PrismaClientKnownRequestError) return PRISMA_ERRORS[err.code] ?? null;
  if (isHttpError(err) && err.status >= 400 && err.status < 500) {
    if (err.status === 400) return AppError.badRequest("Malformed JSON in request body");
    if (err.status === 413) return new AppError(413, "Request body is too large");
    return new AppError(err.status, err.message);
  }
  return null;
}

export function createGlobalErrorHandler({
  isProduction,
}: ErrorHandlerOptions): ErrorRequestHandler {
  // Express recognises error handlers by their 4 parameters.
  return (err, req, res, next) => {
    // The response already started: let Express close the connection.
    if (res.headersSent) {
      next(err);
      return;
    }

    const known = toAppError(err);
    const statusCode = known?.statusCode ?? 500;

    if (statusCode >= 500) {
      req.log.error({ err }, "Unhandled error");
    }

    const body: ApiResponse & { stack?: string } = {
      success: false,
      message:
        known?.message ??
        (isProduction ? "Something went wrong" : String((err as Error)?.message ?? err)),
    };
    if (known?.errors) body.errors = known.errors;
    if (!isProduction && err instanceof Error && statusCode >= 500) body.stack = err.stack;

    res.status(statusCode).json(body);
  };
}
